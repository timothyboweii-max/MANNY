-- Template 2: party_search
-- Parameters:
--   :search_phrase (text, FTS query like 'landscape architect')
--   :field_label (text, like 'LANDSCAPE ARCHITECT:' for context extraction)
--   :ntas (text[], NTA labels from dob_now_job_applications.nta)
--   :max_results (int, default 8)
-- Returns: ranked documents with context around the field label
-- Execution: via nycb_party_search() Postgres function
--
-- Pattern: FTS narrows the candidate set first, then NTA join filters by geography,
-- then context window is extracted around the field label.
-- This avoids ILIKE scans against raw OCR text which would force sequential scans.

WITH nta_bins AS (
  SELECT DISTINCT bin FROM dob_now_job_applications
  WHERE nta = ANY(:ntas)
)
SELECT 
  up.bin, up.job_no, up.filing_number, b.address, b.bldgclass,
  ts_rank(up.ocr_fts, q) AS rank,
  CASE 
    WHEN position(:field_label IN upper(up.ocr_text)) > 0 THEN
      substring(up.ocr_text 
        FROM greatest(1, position(:field_label IN upper(up.ocr_text)) - 30)
        FOR 400)
    ELSE
      substring(up.ocr_text FROM 1 FOR 400)
  END AS context
FROM unified_plans up
JOIN nta_bins nb ON nb.bin = up.bin
JOIN buildings b ON b.bin = up.bin,
     plainto_tsquery('english', :search_phrase) q
WHERE up.ocr_fts @@ q
ORDER BY ts_rank(up.ocr_fts, q) DESC
LIMIT :max_results;
