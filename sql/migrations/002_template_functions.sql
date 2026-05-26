-- Migration 002: Retrieval template functions
-- These functions wrap the six SQL retrieval templates so the application
-- can invoke them via supabase.rpc() without raw SQL strings.

-- ============================================================================
-- Template 1: building_lookup
-- Returns building info + recent PROJECTS (amalgamated jobs, not filings) +
-- open violations + document inventory.
-- ============================================================================
-- Amalgamation logic:
--   Pattern A: filings are grouped by job_no (the part of job_filing_number
--              before the dash). Each job becomes one project row with:
--                - the I1 declared cost as the project value
--                - the MIN(filing_date) as the project start
--                - the MAX(filing_date) as the latest activity
--                - an array of filing-suffix tags (I1, S1, S2, P1, ...)
--                - an array of distinct statuses seen across the series
--                - the I1 applicant as the architect/engineer of record
--   Pattern B (parallel trade filings) is detected post-hoc by the
--   synthesizer when it sees multiple jobs at the same BIN filed on the
--   same date by the same applicant. Not collapsed at the SQL layer
--   because the synthesizer needs to see the parallel jobs to confirm.
-- ============================================================================
CREATE OR REPLACE FUNCTION nycb_building_lookup(p_bin text)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  WITH building AS (
    SELECT b.bin, b.bbl, b.address, b.bldgclass, b.year_built, b.num_floors,
           b.total_floor_area_sqft, b.owner_name, b.total_units, b.zoning_district
    FROM buildings b WHERE b.bin = p_bin
  ),
  recent_jobs AS (
    -- Amalgamate filings into projects, one row per job
    SELECT 
      SPLIT_PART(job_filing_number, '-', 1) AS job_no,
      MIN(filing_date)::date AS initiated,
      MAX(filing_date)::date AS latest_activity,
      MAX(initial_cost::numeric)::bigint AS project_cost,
      COUNT(*) AS filing_count,
      ARRAY_AGG(DISTINCT SPLIT_PART(job_filing_number, '-', 2) 
                ORDER BY SPLIT_PART(job_filing_number, '-', 2)) AS filing_suffixes,
      ARRAY_AGG(DISTINCT filing_status) AS statuses,
      -- I1 applicant carries the architect/engineer of record
      MAX(CASE WHEN job_filing_number LIKE '%-I1' 
            THEN NULLIF(TRIM(COALESCE(applicant_first_name, '') || ' ' || COALESCE(applicant_last_name, '')), '')
            END) AS applicant_on_i1,
      MAX(CASE WHEN job_filing_number LIKE '%-I1' 
            THEN applicant_professional_title END) AS applicant_title,
      -- Scope at the I1 if available
      MAX(CASE WHEN job_filing_number LIKE '%-I1' 
            THEN work_on_floor END) AS work_scope
    FROM dob_now_job_applications
    WHERE bin = p_bin AND filing_date >= CURRENT_DATE - INTERVAL '36 months'
    GROUP BY SPLIT_PART(job_filing_number, '-', 1)
    ORDER BY MIN(filing_date) DESC NULLS LAST
    LIMIT 8
  ),
  open_viols AS (
    SELECT source, issue_date::date, 
           COALESCE(violation_type, '(unspecified)') AS violation_type
    FROM violations v
    WHERE v.bin = p_bin AND v.is_open = true
    ORDER BY issue_date DESC LIMIT 5
  ),
  doc_inventory AS (
    SELECT COUNT(*) AS total_documents,
           COUNT(*) FILTER (WHERE length(coalesce(ocr_text, '')) > 500) AS documents_with_text
    FROM unified_plans up WHERE up.bin = p_bin
  ),
  recent_contractors AS (
    -- Prefer business name; fall back to individual name if no business name on file.
    SELECT
      UPPER(TRIM(COALESCE(
        NULLIF(TRIM(applicant_business_name), ''),
        NULLIF(TRIM(COALESCE(canonical_permittee_name, '')), ''),
        NULLIF(TRIM(COALESCE(applicant_first_name, '') || ' ' || COALESCE(applicant_last_name, '')), '')
      ))) AS contractor,
      permittee_license_type AS license,
      COUNT(*) AS permit_count,
      MAX(issued_date::date) AS latest_permit_date
    FROM dob_now_permit_issuance
    WHERE bin = p_bin
      AND issued_date >= CURRENT_DATE - INTERVAL '36 months'
    GROUP BY
      UPPER(TRIM(COALESCE(
        NULLIF(TRIM(applicant_business_name), ''),
        NULLIF(TRIM(COALESCE(canonical_permittee_name, '')), ''),
        NULLIF(TRIM(COALESCE(applicant_first_name, '') || ' ' || COALESCE(applicant_last_name, '')), '')
      ))),
      permittee_license_type
    ORDER BY MAX(issued_date) DESC NULLS LAST
    LIMIT 10
  )
  SELECT jsonb_build_object(
    'building_info', (SELECT row_to_json(building) FROM building),
    'recent_projects', COALESCE((SELECT jsonb_agg(recent_jobs) FROM recent_jobs), '[]'::jsonb),
    'open_violations', COALESCE((SELECT jsonb_agg(open_viols) FROM open_viols), '[]'::jsonb),
    'document_inventory', (SELECT row_to_json(doc_inventory) FROM doc_inventory),
    'recent_contractors', COALESCE((SELECT jsonb_agg(recent_contractors) FROM recent_contractors), '[]'::jsonb)
  );
$$;

-- ============================================================================
-- Template 2: party_search
-- FTS-first cross-corpus search, narrowed by NTA, with context extraction.
-- ============================================================================
CREATE OR REPLACE FUNCTION nycb_party_search(
  p_search_phrase text,
  p_field_label text,
  p_ntas text[],
  p_max_results int DEFAULT 8
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  WITH nta_bins AS (
    SELECT DISTINCT bin FROM dob_now_job_applications
    WHERE nta = ANY(p_ntas)
  ),
  results AS (
    SELECT up.bin, up.job_no, up.filing_number, b.address, b.bldgclass,
           ts_rank(up.ocr_fts, q) AS rank,
           CASE 
             WHEN position(p_field_label IN upper(up.ocr_text)) > 0 THEN
               substring(up.ocr_text 
                 FROM greatest(1, position(p_field_label IN upper(up.ocr_text)) - 30)
                 FOR 400)
             ELSE
               substring(up.ocr_text FROM 1 FOR 400)
           END AS context
    FROM unified_plans up
    JOIN nta_bins nb ON nb.bin = up.bin
    JOIN buildings b ON b.bin = up.bin,
         plainto_tsquery('english', p_search_phrase) q
    WHERE up.ocr_fts @@ q
    ORDER BY ts_rank(up.ocr_fts, q) DESC
    LIMIT p_max_results
  )
  SELECT COALESCE(jsonb_agg(results), '[]'::jsonb) FROM results;
$$;

-- ============================================================================
-- Template 3: pattern_detection
-- Pure FTS across the entire corpus, no geographic scope
-- ============================================================================
CREATE OR REPLACE FUNCTION nycb_pattern_detection(
  p_search_phrase text,
  p_max_results int DEFAULT 10
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  WITH results AS (
    SELECT up.bin, up.job_no, up.filing_number,
           b.address,
           ts_rank(up.ocr_fts, q) AS rank
    FROM unified_plans up
    LEFT JOIN buildings b ON b.bin = up.bin,
         plainto_tsquery('english', p_search_phrase) q
    WHERE up.ocr_fts @@ q
    ORDER BY ts_rank(up.ocr_fts, q) DESC
    LIMIT p_max_results
  )
  SELECT COALESCE(jsonb_agg(results), '[]'::jsonb) FROM results;
$$;

-- ============================================================================
-- Template 4: comparison
-- Side-by-side metrics across multiple BINs
-- ============================================================================
CREATE OR REPLACE FUNCTION nycb_comparison(p_bins text[])
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  WITH results AS (
    SELECT 
      b.bin, b.address, b.num_floors, b.year_built, b.bldgclass,
      b.total_units, b.zoning_district,
      (SELECT COUNT(*) FROM ll11_fisp_filings WHERE bin = b.bin) AS ll11_filings,
      (SELECT COUNT(*) FROM violations WHERE bin = b.bin AND is_open = true) AS open_violations,
      (SELECT COUNT(*) FROM dob_now_job_applications WHERE bin = b.bin) AS dobnow_filings,
      (SELECT COUNT(*) FROM unified_plans WHERE bin = b.bin) AS document_count
    FROM buildings b
    WHERE b.bin = ANY(p_bins)
  )
  SELECT COALESCE(jsonb_agg(results), '[]'::jsonb) FROM results;
$$;

-- ============================================================================
-- Template 5: specific_question
-- Fetch full text of a specific document by BIN + job
-- ============================================================================
CREATE OR REPLACE FUNCTION nycb_specific_question(
  p_bin text,
  p_job_no text
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  WITH best_doc AS (
    SELECT id, job_no, filing_number, form_name,
           substring(ocr_text FROM 1 FOR 8000) AS content,
           length(ocr_text) AS full_length
    FROM unified_plans
    WHERE bin = p_bin AND job_no = p_job_no
      AND length(coalesce(ocr_text, '')) > 1000
    ORDER BY length(ocr_text) DESC
    LIMIT 1
  ),
  job_series AS (
    -- All filings in this job's series, ordered chronologically
    SELECT job_filing_number, filing_status, filing_date::date,
           initial_cost::int AS cost,
           applicant_first_name || ' ' || applicant_last_name AS applicant,
           applicant_professional_title AS title,
           work_on_floor
    FROM dob_now_job_applications
    WHERE bin = p_bin AND job_filing_number LIKE p_job_no || '-%'
    ORDER BY filing_date NULLS LAST
  ),
  i1_anchor AS (
    -- The I1 filing's date and applicant identify the project's anchor
    SELECT 
      filing_date::date AS i1_date,
      TRIM(COALESCE(applicant_first_name, '') || ' ' || COALESCE(applicant_last_name, '')) AS i1_applicant
    FROM dob_now_job_applications
    WHERE bin = p_bin AND job_filing_number = p_job_no || '-I1'
    LIMIT 1
  ),
  parallel_jobs AS (
    -- Pattern B: other jobs at this BIN filed within 7 days of the I1.
    -- Parallel trade filings (architectural + MEP + sprinkler) typically have
    -- DIFFERENT applicants (RA vs PE), so we do NOT require same-applicant —
    -- the date window plus same-BIN is the actual signal. The synthesizer
    -- decides whether these are truly the same coordinated project.
    SELECT 
      SPLIT_PART(j.job_filing_number, '-', 1) AS parallel_job_no,
      MIN(j.filing_date)::date AS initiated,
      MAX(j.initial_cost::numeric)::bigint AS cost,
      MAX(j.applicant_professional_title) AS title,
      TRIM(COALESCE(MAX(j.applicant_first_name), '') || ' ' || COALESCE(MAX(j.applicant_last_name), '')) AS applicant
    FROM dob_now_job_applications j
    CROSS JOIN i1_anchor a
    WHERE j.bin = p_bin 
      AND SPLIT_PART(j.job_filing_number, '-', 1) != p_job_no
      AND j.filing_date::date BETWEEN a.i1_date - 7 AND a.i1_date + 7
      AND j.job_filing_number LIKE '%-I1'  -- Only the initiating filings of the parallel jobs
    GROUP BY SPLIT_PART(j.job_filing_number, '-', 1)
  )
  SELECT jsonb_build_object(
    'document', (SELECT row_to_json(best_doc) FROM best_doc),
    'job_series', COALESCE((SELECT jsonb_agg(job_series) FROM job_series), '[]'::jsonb),
    'parallel_jobs', COALESCE((SELECT jsonb_agg(parallel_jobs) FROM parallel_jobs), '[]'::jsonb)
  );
$$;

-- ============================================================================
-- Template 6: directory_search
-- Same FTS-first pattern as party_search but returns more results for directory-style queries
-- ============================================================================
CREATE OR REPLACE FUNCTION nycb_directory_search(
  p_search_phrase text,
  p_field_label text,
  p_ntas text[],
  p_max_results int DEFAULT 15
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT nycb_party_search(p_search_phrase, p_field_label, p_ntas, p_max_results);
$$;

-- ============================================================================
-- Helper: resolve an address to a BIN
-- ============================================================================
CREATE OR REPLACE FUNCTION nycb_resolve_address(p_address text)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT bin
  FROM buildings
  WHERE address ILIKE '%' || p_address || '%'
    OR upper(address) = upper(p_address)
  ORDER BY 
    -- Prefer exact matches, then prefix matches
    CASE WHEN upper(address) = upper(p_address) THEN 0
         WHEN upper(address) LIKE upper(p_address) || '%' THEN 1
         ELSE 2 END,
    total_floor_area_sqft DESC NULLS LAST
  LIMIT 1;
$$;

-- ============================================================================
-- Grant execute permissions
-- ============================================================================
GRANT EXECUTE ON FUNCTION nycb_building_lookup(text) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION nycb_party_search(text, text, text[], int) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION nycb_pattern_detection(text, int) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION nycb_comparison(text[]) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION nycb_specific_question(text, text) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION nycb_directory_search(text, text, text[], int) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION nycb_resolve_address(text) TO authenticated, anon;
