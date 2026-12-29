// Newest first. checked = date of the last comparison with the Databricks documentation.
window.UPDATES = { checked: "2026-12-29", log: [
  { date: "2026-12-26", items: [
    "No documentation pages changed. In-depth review of section 1 (Developing code): 6 question explanations corrected.",
    "Jobs API: the current version is 2.2, not 2.1. Two questions updated.",
    "Watermarks: events beyond the threshold are usually dropped, but this is not guaranteed. Two questions updated.",
    "RocksDB is the default state store from Runtime 17.3 LTS, and global init scripts do not run on standard access mode clusters. Two questions updated."
  ] },
  { date: "2026-12-25", items: [
    "Change data feed: there is now an automatic feed on Databricks Runtime 19 and above. The table property is called the legacy feed. Lesson and 3 questions updated.",
    "Partitioning: the documentation recommends liquid clustering between 1 TB and 100 TB. Two lessons and 1 question updated.",
    "Partitioned tables can be converted to liquid clustering in place from Runtime 18.1. Lesson and 2 questions updated.",
    "Disk cache: CACHE SELECT is ignored on SQL warehouses and Runtime 14.2 and above. Lesson updated.",
    "14 documentation links moved to new addresses."
  ] }
] };
