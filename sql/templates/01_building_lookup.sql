-- Template 1: building_lookup (AMALGAMATED VERSION)
-- Parameters: :bin (text, the building's BIN)
-- Returns: building info, recent PROJECTS (job-amalgamated, not filing-rollups),
--          open violations, document inventory.
-- Execution: via nycb_building_lookup(p_bin) Postgres function.
--
-- Amalgamation: filings are grouped by job_no (the part before the dash).
-- Each job is one project. The I1's declared cost is the project value.
-- The I1's applicant carries the architect/engineer of record.
-- Subsequent S-/A-/P-filings are amendments and revisions, not new projects.

WITH building AS (
  SELECT b.bin, b.bbl, b.address, b.bldgclass, b.year_built, b.num_floors,
         b.total_floor_area_sqft, b.owner_name, b.total_units, b.zoning_district
  FROM buildings b WHERE b.bin = :bin
),
recent_projects AS (
  SELECT 
    SPLIT_PART(job_filing_number, '-', 1) AS job_no,
    MIN(filing_date)::date AS initiated,
    MAX(filing_date)::date AS latest_activity,
    MAX(initial_cost::numeric)::bigint AS project_cost,
    COUNT(*) AS filing_count,
    ARRAY_AGG(DISTINCT SPLIT_PART(job_filing_number, '-', 2)
              ORDER BY SPLIT_PART(job_filing_number, '-', 2)) AS filing_suffixes,
    ARRAY_AGG(DISTINCT filing_status) AS statuses,
    MAX(CASE WHEN job_filing_number LIKE '%-I1' 
          THEN NULLIF(TRIM(COALESCE(applicant_first_name, '') || ' ' || COALESCE(applicant_last_name, '')), '')
          END) AS applicant_on_i1,
    MAX(CASE WHEN job_filing_number LIKE '%-I1' 
          THEN applicant_professional_title END) AS applicant_title,
    MAX(CASE WHEN job_filing_number LIKE '%-I1' 
          THEN work_on_floor END) AS work_scope
  FROM dob_now_job_applications
  WHERE bin = :bin AND filing_date >= CURRENT_DATE - INTERVAL '36 months'
  GROUP BY SPLIT_PART(job_filing_number, '-', 1)
  ORDER BY MIN(filing_date) DESC NULLS LAST
  LIMIT 8
),
open_violations AS (
  SELECT source, issue_date::date,
         COALESCE(violation_type, '(unspecified)') AS violation_type
  FROM violations v
  WHERE v.bin = :bin AND v.is_open = true
  ORDER BY issue_date DESC LIMIT 5
),
document_inventory AS (
  SELECT COUNT(*) AS total_documents,
         COUNT(*) FILTER (WHERE length(coalesce(ocr_text, '')) > 500) AS documents_with_text
  FROM unified_plans up WHERE up.bin = :bin
)
SELECT
  (SELECT row_to_json(building) FROM building) AS building_info,
  (SELECT json_agg(recent_projects) FROM recent_projects) AS recent_projects,
  (SELECT json_agg(open_violations) FROM open_violations) AS open_violations,
  (SELECT row_to_json(document_inventory) FROM document_inventory) AS document_inventory;
