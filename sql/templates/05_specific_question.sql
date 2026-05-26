-- Template 5: specific_question (AMALGAMATED VERSION)
-- Parameters: :bin (text), :job_no (text)
-- Returns:
--   - the longest-text document for that BIN+job
--   - the full job series (all filings in the I/S/A/P/B/Z chain)
--   - parallel jobs (other jobs at the same BIN filed within 7 days of the I1,
--     typically parallel trade filings for the same physical project)
-- Execution: via nycb_specific_question() Postgres function.

-- Best document for this BIN + job (longest text wins):
WITH best_doc AS (
  SELECT id, job_no, filing_number, form_name,
         substring(ocr_text FROM 1 FOR 8000) AS content,
         length(ocr_text) AS full_length
  FROM unified_plans
  WHERE bin = :bin AND job_no = :job_no
    AND length(coalesce(ocr_text, '')) > 1000
  ORDER BY length(ocr_text) DESC
  LIMIT 1
),
-- All filings in this job's series (I1 → S/A/P/B/Z amendments):
job_series AS (
  SELECT job_filing_number, filing_status, filing_date::date,
         initial_cost::int AS cost,
         applicant_first_name || ' ' || applicant_last_name AS applicant,
         applicant_professional_title AS title,
         work_on_floor
  FROM dob_now_job_applications
  WHERE bin = :bin AND job_filing_number LIKE :job_no || '-%'
  ORDER BY filing_date NULLS LAST
),
-- The I1 filing's date anchors the parallel-job detection:
i1_anchor AS (
  SELECT filing_date::date AS i1_date
  FROM dob_now_job_applications
  WHERE bin = :bin AND job_filing_number = :job_no || '-I1'
  LIMIT 1
),
-- Pattern B parallel jobs — other I1 filings at this BIN within 7 days
-- of our job's I1. These are likely parallel trade filings for the same
-- physical project (architectural + MEP + sprinkler + plumbing).
parallel_jobs AS (
  SELECT
    SPLIT_PART(j.job_filing_number, '-', 1) AS parallel_job_no,
    MIN(j.filing_date)::date AS initiated,
    MAX(j.initial_cost::numeric)::bigint AS cost,
    MAX(j.applicant_professional_title) AS title,
    TRIM(COALESCE(MAX(j.applicant_first_name), '') || ' ' || COALESCE(MAX(j.applicant_last_name), '')) AS applicant
  FROM dob_now_job_applications j
  CROSS JOIN i1_anchor a
  WHERE j.bin = :bin
    AND SPLIT_PART(j.job_filing_number, '-', 1) != :job_no
    AND j.filing_date::date BETWEEN a.i1_date - 7 AND a.i1_date + 7
    AND j.job_filing_number LIKE '%-I1'
  GROUP BY SPLIT_PART(j.job_filing_number, '-', 1)
)
SELECT
  (SELECT row_to_json(best_doc) FROM best_doc) AS document,
  (SELECT json_agg(job_series) FROM job_series) AS job_series,
  (SELECT json_agg(parallel_jobs) FROM parallel_jobs) AS parallel_jobs;
