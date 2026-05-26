-- Template 3: pattern_detection
-- Parameters: :search_phrase (text), :max_results (int, default 10)
-- Returns: ranked documents across entire NYC corpus, no geographic scope
-- Execution: via nycb_pattern_detection() Postgres function
--
-- This is the simplest, fastest template — pure FTS, no joins to geography.
-- Use for "find every X across NYC" questions.

SELECT 
  up.bin, up.job_no, up.filing_number,
  b.address,
  ts_rank(up.ocr_fts, q) AS rank
FROM unified_plans up
LEFT JOIN buildings b ON b.bin = up.bin,
     plainto_tsquery('english', :search_phrase) q
WHERE up.ocr_fts @@ q
ORDER BY ts_rank(up.ocr_fts, q) DESC
LIMIT :max_results;
