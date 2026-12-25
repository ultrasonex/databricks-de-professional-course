window.LESSONS.push(
{s:3,id:"windows",t:"Window functions, joins and aggregations",d:"sql/language-manual/functions/row_number",m:"window function|ROW_NUMBER|RANK|LAG|rowsBetween|GROUP(ING| BY)|\\bjoin\\b",
say:["A window function looks at related rows without collapsing them. `row_number()` over a key ordered by time is the standard way to keep the latest record. `lag()` compares with the previous row. `sum() over` gives running totals.","Frames matter. With an ORDER BY and no frame, the default is a RANGE from the start to the current value, so rows that tie are all included. Write ROWS when you mean rows."],
pick:[["Latest record per customer","row_number() = 1, ordered by time descending"],["Ties share a rank, no gaps","dense_rank()"],["Rows in A with no match in B","Left anti join"],["Subtotals at several levels","ROLLUP, CUBE or GROUPING SETS"]],
code:`SELECT * FROM orders
QUALIFY row_number() OVER (
  PARTITION BY customer_id
  ORDER BY updated_at DESC) = 1;

SELECT day, sum(amount) OVER (
  ORDER BY day
  ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS last_7_rows
FROM daily;`,
trap:"dropDuplicates keeps an arbitrary row. If the question says 'keep the latest', you need row_number.",
n:["r1|0,0|src|Ann, Mon|Oslo","r2|0,1|src|Ann, Wed|Rome","r3|0,2|src|Bo, Tue|Bern","w|2,1|eng|row_number()|per customer, newest first","a|4,0|s|Ann, Rome|","b|4,2|s|Bo, Bern|"],
e:["r1>w","r2>w","r3>w","w>a","w>b"],
st:[{c:"Ann appears twice and Bo once.",on:"r1 r2 r3"},{c:"PARTITION BY groups the rows by customer, without collapsing them.",on:"w",f:"r1>w r2>w r3>w"},{c:"Within each customer, the newest row gets number 1.",on:"r1 r2 r3",s:{r1:"Oslo, number 2",r2:"Rome, number 1",r3:"Bern, number 1"}},{c:"QUALIFY keeps only number 1.",on:"r2 r3",off:"r1",f:"w>a w>b",ok:"a b"}]},

{s:3,id:"variant",t:"Semi-structured data with VARIANT",d:"semi-structured/variant",m:"VARIANT|parse_json|variant_",
say:["VARIANT stores JSON in a binary form that is quick to read, with no schema declared in advance. Load it with `parse_json`, or `try_parse_json` when some payloads may be broken. Read fields with a colon path or `variant_get`, and cast them.","It suits payloads whose shape changes. For fields you filter on all the time, extract typed columns, because a VARIANT column cannot be a clustering or partition key."],
pick:[["Shape varies between records","VARIANT"],["Shape is fixed and known","STRUCT or typed columns"],["Some payloads are not valid JSON","try_parse_json"],["Field is filtered in most queries","Copy it to a typed column and cluster on it"]],
code:`CREATE TABLE bronze (id BIGINT, payload VARIANT);

INSERT INTO bronze SELECT id, try_parse_json(raw) FROM landing;

SELECT payload:device.os::string AS os,
       try_variant_get(payload, '$.temp', 'double') AS temp
FROM bronze;

SELECT id, item.value:sku::string AS sku
FROM bronze, LATERAL variant_explode(payload:items) AS item;`,
trap:"variant_get raises an error when a value cannot be cast. try_variant_get returns NULL instead.",
n:["j1|0,0|src|{os, temp}|","j2|0,1|src|{os, items[]}|","j3|0,2|src|{os: |broken JSON","p|2,1|eng|try_parse_json|","v|3,0|b|VARIANT column|any shape","os|4,0|s|os: string|","n|4,2|doc|NULL|to quarantine"],
e:["j1>p","j2>p","j3>p","p>v","v>os","p>n"],
st:[{c:"Three payloads, three shapes, and one of them is broken.",on:"j1 j2 j3",bad:"j3"},{c:"try_parse_json turns the valid ones into VARIANT values.",on:"j1 j2 p v",f:"j1>p j2>p p>v",ok:"v"},{c:"The broken one becomes NULL, so the batch carries on.",on:"j3 p n",f:"j3>p p>n"},{c:"A colon path reads a field from whatever shape is there.",on:"v os",f:"v>os",s:{os:"payload:os::string"},ok:"os"},{c:"If most queries filter on os, store it as its own typed column.",on:"os",s:{os:"clustered column"}}]},

{s:3,id:"ai",t:"Use AI functions in a pipeline",d:"large-language-models/ai-functions",m:"ai_query|ai_classify|ai_extract|AI function|ai_",
say:["AI functions call a model from SQL or PySpark, one result per row. Start with the task functions, such as `ai_classify`, `ai_extract`, `ai_summarize` and `ai_translate`. They need no prompt or endpoint choice.","`ai_query` is the general one. You choose the endpoint and prompt, and can ask for structured output. On large batches set `failOnError => false`, so that one bad row does not lose the whole job."],
pick:[["Label text with a fixed list","ai_classify"],["Your own or a chosen model","ai_query"],["Long batch, occasional model errors","failOnError => false, then retry rows with an error"],["Avoid paying twice for the same rows","Run it in an incremental pipeline step"]],
code:`SELECT id,
  ai_classify(body, ARRAY('billing', 'defect', 'other')) AS queue,
  ai_query(
    'my-endpoint',
    concat('Summarize this ticket: ', body),
    failOnError => false) AS answer
FROM STREAM(silver_tickets);`,
trap:"Putting ai_query in a view re-runs the model on every read. Store the results in a table.",
n:["t|0,1|s|Tickets|new rows only","c|2,0|eng|ai_classify|fixed labels","q|2,2|eng|ai_query|your prompt","g|4,0|g|Enriched table|","r|4,2|doc|Retry list|"],
e:["t>c","t>q","c>g","q>g","q>r"],
st:[{c:"An incremental step picks up only the new tickets.",on:"t"},{c:"ai_classify gives each one a label from your list.",on:"c g",f:"t>c c>g",s:{g:"queue = billing"}},{c:"ai_query sends your own prompt to the endpoint you chose.",on:"q g",f:"t>q q>g",s:{g:"queue + summary"}},{c:"One row hits a model error. With failOnError false, the rest still finish.",on:"q r",f:"q>r",s:{r:"1 row, errorMessage"}},{c:"Successful rows are stored, and only the failed row is retried.",on:"g r",ok:"g"}]},

{s:3,id:"expectations",t:"Control bad records with expectations",d:"ldp/expectations",m:"expect|quarantine|ON VIOLATION|data quality",
say:["An expectation is a named rule on a dataset in a pipeline. There are three reactions: keep the row and count it (the default), drop the row, or fail the update. Pass and fail counts go to the event log.","There is no built-in 'quarantine' action. You build it: apply the rules, flag the rows that break any of them, and send flagged rows to their own table so nothing is lost."],
pick:[["Measure quality, change nothing","expect"],["Bad rows are useless downstream","expect_or_drop"],["Bad data must never be published","expect_or_fail"],["Keep bad rows for review","Quarantine table with the opposite condition"]],
code:`rules = {"has_id": "id IS NOT NULL", "positive": "amount > 0"}
bad = "NOT(" + " AND ".join(rules.values()) + ")"

@dp.table
@dp.expect_all_or_drop(rules)
def orders_clean():
    return spark.readStream.table("orders_raw")

@dp.table
def orders_quarantine():
    return spark.readStream.table("orders_raw").where(
        f"coalesce({bad}, true)")`,
trap:"Dropped rows are counted but not kept anywhere. If the question mentions review or audit, drop alone is not enough.",
n:["g|0,0|src|Good row|","b|0,2|src|Bad row|amount = -5","x|2,1|eng|Expectation|amount > 0","c|4,0|s|Clean table|","q|4,1|doc|Quarantine|","l|4,2|doc|Event log|"],
e:["g>x","b>x","x>c","x>q","x>l"],
st:[{c:"Every row is checked against the rule.",on:"g b x",f:"g>x b>x"},{c:"Warn: both rows are kept and the failure is counted.",on:"x c l",f:"x>c x>l",s:{x:"expect",c:"2 rows",l:"1 failed"}},{c:"Drop: only the good row passes. The bad one is counted, then gone.",on:"x c l",f:"x>c x>l",s:{x:"expect_or_drop",c:"1 row",l:"1 dropped"},off:"b"},{c:"Fail: the update stops and nothing is published.",on:"x c",bad:"x c",s:{x:"expect_or_fail",c:"rolled back"}},{c:"Quarantine: good rows go on, bad rows are kept for review.",on:"x c q",f:"x>c x>q",s:{x:"drop + quarantine",c:"1 row",q:"1 row to review"},ok:"c q"}]},

{s:4,id:"system-tables",t:"Answer cost and audit questions with system tables",d:"admin/system-tables/billing",m:"system\\.|system table|list_prices|audit log",
say:["System tables are read-only tables in the `system` catalog, covering the whole account. Use them to answer 'who, what, how much' with SQL.","Know which schema answers what: `billing` for usage and prices, `access` for audit and lineage, `compute` for clusters and warehouses, `lakeflow` for jobs and runs, `query` for query history. Usage is in DBUs, so join to prices to get money."],
pick:[["Which job cost the most","billing.usage joined to billing.list_prices"],["Who read this table","access.audit"],["Which tasks failed this week","lakeflow.job_task_run_timeline"],["What depends on this table","access.table_lineage"]],
code:`SELECT u.usage_metadata.job_id,
       sum(u.usage_quantity * p.pricing.default) AS list_cost
FROM system.billing.usage u
JOIN system.billing.list_prices p
  ON  u.cloud = p.cloud
  AND u.sku_name = p.sku_name
  AND u.usage_start_time >= p.price_start_time
  AND (p.price_end_time IS NULL
       OR u.usage_start_time < p.price_end_time)
WHERE u.usage_date >= current_date() - 30
GROUP BY ALL ORDER BY list_cost DESC;`,
trap:"Prices change over time. Join only on sku_name and each usage row matches every old price, so the total is several times too high.",
n:["u|0,0|src|billing.usage|10 DBU, March","p1|0,1|doc|Price A|until February","p2|0,2|doc|Price B|from March","j|2,1|eng|Join|on sku_name","r|4,1|g|Cost per job|"],
e:["u>j","p1>j","p2>j","j>r"],
st:[{c:"Usage says how many DBUs were used. Prices have their own table.",on:"u p1 p2"},{c:"Joining only on the SKU matches both the old and the new price.",on:"j",f:"u>j p1>j p2>j"},{c:"The usage row is counted twice.",on:"r",f:"j>r",bad:"r",s:{r:"counted twice"}},{c:"Add the price's start and end time to the join.",on:"j p2",off:"p1",s:{j:"on SKU and time"},f:"u>j p2>j"},{c:"Each usage row now meets exactly one price.",on:"r",f:"j>r",s:{r:"correct cost"},ok:"r"}]},

{s:4,id:"api-monitoring",t:"Monitor through the API, CLI and SDK",d:"dev-tools/cli/reference/jobs-commands",m:"runs/get|get-output|list-runs|SDK|REST API|databricks (jobs|pipelines)",
say:["When a check must run in a script, use the REST API or one of its wrappers. The CLI is easiest in shell scripts and the Python SDK in Python. All three expose the same operations.","A multitask run has one run ID, and each task has its own. To get an error message you first read the run, find the failed task, and then ask for that task's output."],
pick:[["Is a run still in progress","jobs list-runs --active-only"],["Error text of a failed task","runs/get, then runs/get-output with the task's run_id"],["Pipeline errors in CI","list_pipeline_events filtered to ERROR"],["Trends over months","System tables, not thousands of API calls"]],
code:`from databricks.sdk import WorkspaceClient
w = WorkspaceClient()

run = w.jobs.get_run(run_id=RUN_ID)
for t in run.tasks:
    if t.state.result_state and t.state.result_state.value == "FAILED":
        out = w.jobs.get_run_output(run_id=t.run_id)
        print(t.task_key, out.error)`,
trap:"Calling get-output with the parent run ID of a multitask job fails. It needs the ID of a single task run.",
n:["s|0,1|who|Script|","r|2,0|eng|runs/get|run 900","o|2,2|eng|runs/get-output|","a|4,0|s|ingest|901, success","b|4,2|b|clean|902, failed"],
e:["s>r","s>o","r>a","r>b","o>b"],
st:[{c:"A script wants the error message from failed job run 900.",on:"s"},{c:"Asking for the output of run 900 is rejected, because it has several tasks.",on:"o",bad:"o",f:"s>o",s:{o:"run 900: error"}},{c:"First read the run. It lists each task with its own run ID.",on:"r a b",f:"s>r r>a r>b"},{c:"Task run 902 is the one that failed.",on:"b",bad:"b"},{c:"Ask for the output of 902 and the error text comes back.",on:"o b",f:"s>o o>b",s:{o:"run 902: error text"},ok:"o"}]},

{s:4,id:"event-log",t:"Read the pipeline event log",d:"ldp/monitor-event-logs",m:"event log|event_log|flow_progress|backlog",
say:["Every Lakeflow pipeline writes an event log: updates, flow progress, data quality results and errors. It is a table you can query, so it can feed dashboards and CI checks.","The event you will use most is `flow_progress`. Its details hold rows written, backlog, and pass and fail counts for each expectation. Filter by update ID to look at one run."],
pick:[["How many rows failed a rule","flow_progress, data quality expectations"],["Which flow is falling behind","backlog metrics per flow"],["Why did the update fail","Events with level ERROR"],["Did the view refresh incrementally","planning_information events"]],
code:`SELECT timestamp, origin.flow_name,
  details:flow_progress.metrics.num_output_rows::bigint AS rows,
  details:flow_progress.data_quality.dropped_records::bigint AS dropped
FROM event_log(TABLE(main.gold.orders))
WHERE event_type = 'flow_progress'
ORDER BY timestamp DESC;`,
trap:"Table history shows writes, not rule results. Expectation counts are only in the event log and the pipeline UI.",
n:["b|0,0|b|Bronze flow|","s|0,1|s|Silver flow|","g|0,2|g|Gold flow|","l|2,1|eng|Event log|","q|4,0|doc|Quality|","k|4,2|doc|Backlog|"],
e:["b>l","s>l","g>l","l>q","l>k"],
st:[{c:"Each flow reports its progress as the pipeline runs.",on:"b s g l",f:"b>l s>l g>l"},{c:"flow_progress events carry pass and fail counts for every expectation.",on:"l q",f:"l>q",s:{q:"312 rows dropped"}},{c:"They also carry the backlog of each flow.",on:"l k",f:"l>k",s:{k:"silver: 40 GB"}},{c:"Silver is the bottleneck, so gold is late for no fault of its own.",on:"s",bad:"s",s:{s:"behind"}}]},

{s:4,id:"alerts",t:"Alert on data, cost and quality",d:"sql/user/alerts/create",m:"alert|anomaly|notification",
say:["An alert runs a query on a schedule and compares the result with a condition. Because the query can read any governed table, the same tool covers business metrics, data quality, spending from system tables, security events and scores from AI agents.","An alert can also be a task in a job. The task reports its state, and an If/else task can branch on it. For freshness and row-count checks on many tables, anomaly detection avoids writing SQL for each one."],
pick:[["Daily spend above a limit","Alert on billing.usage"],["Stop publishing when nulls spike","Alert task, then If/else on its state"],["Every table in a schema is fresh","Anomaly detection with an alert rule"],["Job failed or ran long","Job notifications, not a SQL alert"]],
code:`-- alert query: condition  null_rate > 0.02
SELECT count_if(email IS NULL) / count(*) AS null_rate
FROM main.silver.customers
WHERE ingest_date = current_date();

-- If/else condition in the job
{{tasks.null_check.output.alert_state}} == "TRIGGERED"`,
trap:"A triggered alert task still finishes as Succeeded. Without an If/else after it, the job carries on and publishes.",
n:["t|0,1|s|Silver table|null rate 6%","a|1,1|eng|Alert task|limit 2%","i|2,1|doc|If/else|on alert state","p|4,0|g|Publish|","q|4,2|b|Quarantine|","n|1,2|who|On-call|"],
e:["t>a","a>i","a>n","i>p","i>q"],
st:[{c:"The alert query measures the null rate.",on:"t a",f:"t>a"},{c:"6% is over the limit, so the alert is TRIGGERED and on-call is notified.",on:"a n",f:"a>n",s:{a:"TRIGGERED"}},{c:"The task itself still counts as Succeeded, because it did its job.",on:"a",ok:"a"},{c:"The If/else reads the alert state.",on:"i",f:"a>i"},{c:"The data goes to quarantine and gold stays clean.",on:"q",off:"p",f:"i>q",ok:"q",s:{p:"not run"}}]},

{s:4,id:"jobs-ui",t:"Follow job runs in the UI and API",d:"jobs/monitor",m:"Jobs UI|matrix|run (duration|status|details)|timeline|Succeeded with failures|duration",
say:["The Runs tab shows a matrix of recent runs, so a task that keeps failing or slowing down stands out. A run's detail page splits its duration into queueing, waiting for compute, installing libraries and running.","Set duration thresholds and notifications on the job so that slow runs tell you, rather than you checking. The Jobs API returns the same timings when you need them elsewhere."],
pick:[["Same task fails every night","Matrix view of runs"],["Run is longer but code is unchanged","Duration breakdown"],["Warn before a deadline is missed","Duration warning threshold"],["Streaming job falls behind","Streaming backlog notification"]],
code:`# job settings
health:
  rules:
    - metric: RUN_DURATION_SECONDS
      op: GREATER_THAN
      value: 3600
email_notifications:
  on_duration_warning_threshold_exceeded: [oncall@example.com]
  on_failure: [oncall@example.com]`,
trap:"'Succeeded with failures' means some task failed but every final task succeeded. Notifications treat that run as a success.",
n:["q|0,1|doc|Queued|1 min","w|1,1|doc|Waiting for compute|2 min","l|2,1|doc|Libraries|1 min","r|3,1|eng|Running|30 min","d|4,1|who|Done|34 min"],
e:["q>w","w>l","l>r","r>d"],
st:[{c:"A normal run spends most of its time running.",on:"q w l r d",f:"q>w w>l l>r r>d"},{c:"Lately the job takes 15 minutes longer.",on:"d",bad:"d",s:{d:"49 min"}},{c:"The breakdown shows the running time has not changed.",on:"r",ok:"r"},{c:"The extra time is all spent installing libraries.",on:"l",bad:"l",s:{l:"16 min"}},{c:"So the fix is in the environment, not in the query.",on:"l",ok:"l",s:{l:"prebuilt wheel, 1 min",d:"34 min"}}]},

{s:5,id:"managed",t:"Let managed tables maintain themselves",d:"optimizations/predictive-optimization",m:"predictive optimization|managed table|SET MANAGED",
say:["Unity Catalog managed tables let the platform look after the files. Predictive optimization watches how tables are used and runs `OPTIMIZE`, `VACUUM` and `ANALYZE` when the benefit is worth the cost. Your scheduled maintenance jobs can go.","It works only for managed tables, not external ones. You can switch it on for the account and override it for a catalog, schema or table."],
pick:[["Team spends hours on OPTIMIZE schedules","Managed tables with predictive optimization"],["Files must stay at a path other tools write to","External table, and maintain it yourself"],["Turn it off for one schema","DISABLE at schema level; lower levels win"]],
code:`ALTER TABLE main.sales.orders SET MANAGED;

ALTER CATALOG main ENABLE PREDICTIVE OPTIMIZATION;

SELECT table_name, operation_type, usage_quantity
FROM system.storage.predictive_optimization_operations_history;`,
trap:"Predictive optimization does not run ZORDER. It works with liquid clustering.",
n:["x|0,0|src|External table|","m|0,2|s|Managed table|","po|2,2|eng|Predictive optimization|","j|2,0|who|Your schedule|","o|4,0|doc|OPTIMIZE|","v|4,1|doc|VACUUM|","a|4,2|doc|ANALYZE|"],
e:["x>j","m>po","j>o","j>v","po>o","po>v","po>a"],
st:[{c:"With external tables, someone has to schedule the maintenance.",on:"x j",f:"x>j"},{c:"Fixed schedules run too often on some tables and too rarely on others.",on:"j o v",f:"j>o j>v",bad:"j"},{c:"With managed tables, the platform watches the real usage.",on:"m po",f:"m>po"},{c:"It runs each operation when it is worth doing.",on:"po o v a",f:"po>o po>v po>a",ok:"o v a"},{c:"Delete the old maintenance jobs so the work is not done twice.",on:"j",off:"j x",s:{j:"removed"},ok:"po"}]},

{s:5,id:"delta-choice",t:"Match the Delta feature to the access pattern",d:"tables/features/deletion-vectors",m:"deletion vector|CLUSTER BY AUTO|automatic (liquid )?clustering|write amplification",
say:["Deletion vectors help writes. Instead of rewriting a whole file to change one row, Delta marks the old row as deleted and writes only the new one. Readers skip marked rows.","Liquid clustering helps reads, by keeping similar values in the same files so that filters skip most of them. `CLUSTER BY AUTO` goes further and picks the keys from your query history, which is ideal when patterns keep changing. It needs a managed table with predictive optimization."],
pick:[["Many small updates and deletes","Deletion vectors"],["Known filter columns","CLUSTER BY those columns"],["Filters change every quarter","CLUSTER BY AUTO"],["Data must physically disappear","REORG ... APPLY (PURGE), then VACUUM"]],
code:`ALTER TABLE orders SET TBLPROPERTIES
  ('delta.enableDeletionVectors' = true);

ALTER TABLE orders CLUSTER BY (customer_id, order_date);

ALTER TABLE orders CLUSTER BY AUTO;`,
trap:"With deletion vectors, DELETE does not remove the bytes. For GDPR you still need REORG PURGE and VACUUM.",
n:["u|0,1|src|Update 1 row|","f|2,0|b|File, 1M rows|","n|4,0|s|Rewritten file|","dv|2,1|eng|Deletion vector|","s|2,2|s|Small new file|"],
e:["u>f","f>n","u>dv","u>s"],
st:[{c:"One row must change in a file of a million rows.",on:"u f"},{c:"Without deletion vectors the whole file is written again.",on:"f n",f:"u>f f>n",bad:"n",s:{n:"1M rows written"}},{c:"With deletion vectors, the old row is only marked as removed.",on:"dv f",f:"u>dv",s:{dv:"row 42 removed",n:"not needed"},off:"n"},{c:"The new version of the row goes to a small file.",on:"s",f:"u>s",s:{s:"1 row written"},ok:"s"},{c:"Later compaction merges it all back into tidy files.",on:"f dv s",ok:"f",s:{f:"compacted"}}]},

{s:5,id:"cache",t:"Speed up repeated reads with the disk cache",d:"optimizations/disk-cache",m:"disk cache|Delta cache|cache",
say:["The disk cache (the exam guide says Delta cache) keeps copies of remote Parquet data on the workers' local SSDs. The first read comes from cloud storage and later reads of the same data are local. There is nothing to change in your code.","It stays correct by itself: when a file is replaced, the old copy is no longer used. It is different from `df.cache()`, which holds a computed result in Spark memory and is your job to release."],
pick:[["Many queries read the same tables","Disk cache on SSD-backed workers"],["One expensive intermediate result reused in a job","df.cache(), then unpersist()"],["Same query text again on a warehouse","Query result cache"]],
code:`-- on by default on supported instance types
SET spark.databricks.io.cache.enabled = true;

-- CACHE SELECT used to preload the cache. SQL warehouses
-- and Runtime 14.2+ ignore it and cache automatically.`,
trap:"The cache belongs to the workers. When the cluster stops or shrinks, that part is lost and the next read is remote again.",
n:["q1|0,0|who|Query 1|","q2|0,2|who|Query 2|","ssd|2,1|eng|Local SSD|empty","c|4,1|src|Cloud storage|"],
e:["q1>ssd","c>ssd","q2>ssd"],
st:[{c:"The first query needs a file that is only in cloud storage.",on:"q1 c",f:"q1>ssd"},{c:"It is read remotely, and a copy stays on the worker's SSD.",on:"c ssd",f:"c>ssd",s:{ssd:"file A cached"}},{c:"A different query needs the same file and reads it locally.",on:"q2 ssd",f:"q2>ssd",ok:"q2"},{c:"A MERGE replaces file A with file B.",on:"c",s:{c:"file B"}},{c:"The stale copy is not used. File B is fetched, with nothing for you to do.",on:"ssd c",f:"c>ssd",s:{ssd:"file B cached"},ok:"ssd"}]},

{s:5,id:"cdf",t:"Process only what changed with Change Data Feed",d:"tables/features/change-data-feed",m:"change data feed|CDF|readChangeFeed|table_changes|_change_type",
say:["Change Data Feed records row-level inserts, updates and deletes in a Delta table. Downstream jobs read only those changes instead of scanning everything or comparing snapshots.","Each change has a `_change_type`: insert, delete, update_preimage or update_postimage. It is not a permanent archive.","There are now two versions. The table property shown below is the legacy feed: it records changes from the moment you enable it. On Databricks Runtime 19 and above, tables with row tracking get an automatic feed that works out changes at read time. Reading is the same for both."],
pick:[["Update an aggregate after edits upstream","Read the change feed"],["Append-only source","A plain stream is enough"],["Need the new values of updated rows","update_postimage"],["Audit trail for years","Copy the changes to your own table"]],
code:`ALTER TABLE silver.customers
  SET TBLPROPERTIES (delta.enableChangeDataFeed = true);

changes = (spark.readStream
  .option("readChangeFeed", "true")
  .table("silver.customers")
  .where("_change_type != 'update_preimage'"))`,
trap:"With the table property, changes made before you enabled it are not in the feed. Load the current table first, then follow the feed.",
n:["t|0,1|s|Silver, 1B rows|","fs|2,0|eng|Full scan|","cf|2,2|eng|Change feed|","g|4,1|g|Gold|"],
e:["t>fs","t>cf","fs>g","cf>g"],
st:[{c:"One customer changes in a table of a billion rows.",on:"t",s:{t:"1 row updated"}},{c:"Without the feed, the job reads everything to find it.",on:"fs",f:"t>fs fs>g",bad:"fs",s:{fs:"1B rows read"}},{c:"The feed holds the row before and after the change.",on:"cf",f:"t>cf",s:{cf:"preimage, postimage"}},{c:"The job keeps the postimage and updates gold.",on:"cf g",f:"cf>g",s:{cf:"1 change read",g:"up to date"},ok:"g"}]},

{s:5,id:"query-profile",t:"Find the bottleneck in the query profile",d:"sql/user/queries/query-profile",m:"query profile|spill|shuffle|skew|broadcast|pruned|data skipping",
say:["The query profile draws the plan as a tree of operators, with time, rows and memory for each. Go to the operator that takes the most time, then ask why.","Three patterns explain most slow queries. The scan reads nearly every file: the filter cannot skip data. A shuffle dominates the join: a small table should be broadcast. An operator spills or one task lags: the data is skewed or the partitions are too large."],
pick:[["Few files pruned","Cluster on the filter column; do not wrap it in a function"],["Small table joined by shuffling both sides","Broadcast it, or refresh statistics"],["One task runs far longer","Skew: adaptive execution or salting"],["Spill to disk","More partitions or more memory"]],
code:`-- blocks file skipping
WHERE cast(event_date AS STRING) = '2026-10-01'
-- allows it
WHERE event_date = DATE'2026-10-01'

SELECT /*+ BROADCAST(d) */ *
FROM fact f JOIN dim d ON f.dim_id = d.id;`,
trap:"A bigger warehouse hides the symptom and costs more. If the profile shows a cause, the best answer fixes the cause.",
n:["sf|0,0|b|Scan fact|2 TB","sd|0,2|b|Scan dimension|20 MB","x1|1,0|eng|Shuffle|","x2|1,2|eng|Shuffle|","j|3,1|eng|Join|","r|4,1|g|Result|"],
e:["sf>x1","sd>x2","x1>j","x2>j","j>r"],
st:[{c:"A large fact table joins a tiny dimension.",on:"sf sd"},{c:"Both sides are shuffled, and the fact side takes most of the time.",on:"x1 x2",f:"sf>x1 sd>x2 x1>j x2>j",bad:"x1",s:{x1:"85% of the time"}},{c:"The planner had no statistics, so it did not know the dimension was small.",on:"sd",bad:"sd"},{c:"Broadcast the dimension: every executor gets a full copy.",on:"x2 j",f:"sd>x2 x2>j",s:{x2:"Broadcast"}},{c:"The fact table is joined where it is, with no shuffle.",on:"sf j r",f:"x1>j j>r",s:{x1:"no shuffle"},ok:"r"}]},

{s:5,id:"clustering-vs",t:"Liquid clustering, partitioning or ZORDER",d:"tables/clustering",m:"liquid clustering|ZORDER|Z-ORDER|partition(ing|ed) by|CLUSTER BY \\(",
say:["Databricks recommends liquid clustering for new tables. It handles columns with many or few distinct values, works incrementally, and lets you change the keys without rewriting the table.","The documentation gives clear limits. Under 1 TB, do not partition. From 1 to 100 TB, use liquid clustering instead. Above 100 TB partitioning might help, but test liquid clustering first, and keep at least 1 GB in each partition. ZORDER is the older approach and cannot be combined with liquid clustering."],
pick:[["New table, any size","Liquid clustering"],["Filter on a high-cardinality ID","Liquid clustering, never a partition"],["Over 100 TB, and tests show a gain","Partitioning by date can still fit"],["Existing partitioned table","ALTER TABLE ... REPLACE PARTITIONED BY WITH CLUSTER BY (Runtime 18.1+)"]],
code:`CREATE TABLE events (...) CLUSTER BY (customer_id, event_date);

-- change the keys later; new data uses them
ALTER TABLE events CLUSTER BY (device_id);

OPTIMIZE events;        -- incremental
OPTIMIZE events FULL;   -- recluster everything`,
trap:"Partitioning by customer_id with a million customers makes a million tiny partitions. High cardinality plus partitioning is always the wrong answer.",
n:["q|0,1|who|One customer|","p|2,0|b|Partition by ID|","l|2,2|eng|Liquid clustering|","m|4,0|src|1,000,000 folders|","f|4,2|s|Even files|"],
e:["q>p","q>l","p>m","l>f"],
st:[{c:"Queries filter on customer_id, which has a million values.",on:"q"},{c:"Partitioning creates a folder for every customer.",on:"p m",f:"q>p p>m",bad:"m",s:{m:"tiny files"}},{c:"Liquid clustering groups nearby IDs in files of a sensible size.",on:"l f",f:"q>l l>f",s:{f:"IDs 1-900, 901-1800"},ok:"f"},{c:"File statistics show which file can hold the customer. The rest are skipped.",on:"f",s:{f:"1 of 1,100 read"},ok:"f"},{c:"If the filters change, change the keys. Old data is reclustered over time.",on:"l",s:{l:"new keys: device_id"}}]}
);
