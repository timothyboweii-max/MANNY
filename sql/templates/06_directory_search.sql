-- Template 6: directory_search
-- Parameters: same as party_search but with larger default max_results (15)
-- Returns: ranked list of distinct professionals/firms in the area
-- Execution: via nycb_directory_search() — wraps nycb_party_search()
--
-- Use for "give me a list of X in neighborhood Y" questions.
-- Same SQL pattern as party_search. Distinction is intent: party_search returns
-- one best match the synthesizer reads carefully; directory_search returns a list.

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
