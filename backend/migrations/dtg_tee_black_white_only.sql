-- DTG 100% cotton tee (0de86104-0582-4da2-84c5-f46a2878d122) is temporarily Black & White only.
-- Removes the color templates for every other color. Rollback: dtg_tee_black_white_only_rollback.sql
DELETE FROM product_templates
WHERE product_id = '0de86104-0582-4da2-84c5-f46a2878d122'
  AND color_id NOT IN ('black', 'white');
