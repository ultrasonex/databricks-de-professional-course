# Keeping the course current

1. Run `node tools/check-docs.mjs --text /tmp/docs`. It lists pages that changed, moved or cannot be reached, with the lessons and questions that use them. Keep the page text out of Git: it is Databricks' copyright.
2. For each changed page, read the changed sections. Decide whether a fact in the listed lessons or questions is now wrong, renamed or outdated. Most changes are wording only and need no edit.
3. Edit only what the documentation supports:
   - Lessons: `data/lessons-1.js` to `lessons-3.js`. Keep the text in your own words.
   - Questions: add an entry with a reason (`why`) to `tools/corrections.json`, then run `node tools/apply-corrections.mjs`. Use `"drop": 1` for a question that can no longer be fixed.
   - Moved pages: add them to `tools/moved-docs.json`, change `d:` in the lessons, and run `apply-corrections.mjs`.
4. Check the [certification page](https://www.databricks.com/learn/certification/data-engineer-professional) for a newer exam guide. A new guide can change sections, weights and objectives (`data/sections.js`).
5. Add what changed to the top of `data/updates.js` and set `checked` to today's date. If nothing changed, only set the date.
6. Run `node tools/check.mjs`. It must print OK.
7. Run `node tools/check-docs.mjs --save` to store the new baseline, then commit.

If a page cannot be reached, its old baseline is kept, so the change is found next time.
