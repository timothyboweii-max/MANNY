-- Template 4: comparison
-- Parameters: :bins (text[], array of BINs to compare)
-- Returns: side-by-side metrics across each BIN
-- Execution: via nycb_comparison() Postgres function
--
-- Use for "compare X and Y" questions. The synthesizer formats the comparison.

SELECT 
  b.bin, b.address, b.num_floors, b.year_built, b.bldgclass,
  b.total_units, b.zoning_district,
  (SELECT COUNT(*) FROM ll11_fisp_filings WHERE bin = b.bin) AS ll11_filings,
  (SELECT COUNT(*) FROM violations WHERE bin = b.bin AND is_open = true) AS open_violations,
  (SELECT COUNT(*) FROM dob_now_job_applications WHERE bin = b.bin) AS dobnow_filings,
  (SELECT COUNT(*) FROM unified_plans WHERE bin = b.bin) AS document_count
FROM buildings b
WHERE b.bin = ANY(:bins);
