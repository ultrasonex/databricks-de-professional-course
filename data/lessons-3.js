window.LESSONS.push(
{s:6,id:"acls",t:"Give the least access that works",d:"data-governance/unity-catalog/access-control/privileges-reference",m:"least.privilege|CAN (USE|MANAGE|VIEW|RUN)|ACL|service principal|GRANT",
say:["Two systems work together. Unity Catalog privileges protect data: catalogs, schemas, tables, volumes, functions. Workspace permissions protect things you run: jobs, warehouses, notebooks, clusters.","To read a table you need `USE CATALOG`, `USE SCHEMA` and `SELECT`. To query it through a warehouse you also need `CAN USE` on that warehouse. Grant to groups, and run production as a service principal."],
pick:[["Run and repair a job, not edit it","CAN MANAGE RUN"],["Query through a warehouse","CAN USE, plus the data privileges"],["Find data without reading it","BROWSE"],["Production job identity","Service principal, not a person"]],
code:`GRANT USE CATALOG ON CATALOG prod TO \`analysts\`;
GRANT USE SCHEMA, SELECT ON SCHEMA prod.gold TO \`analysts\`;

# in a bundle job
permissions:
  - group_name: support
    level: CAN_MANAGE_RUN`,
trap:"SELECT alone is not enough. Without USE CATALOG and USE SCHEMA on the parents, the query is refused.",
n:["a|0,1|who|Analyst|","w|1,1|eng|SQL warehouse|CAN USE","c|2,1|doc|Catalog prod|","s|3,1|doc|Schema gold|","t|4,1|g|Table sales|"],
e:["a>w","w>c","c>s","s>t"],
st:[{c:"The analyst has SELECT on the table and nothing else.",on:"a t",s:{t:"SELECT granted"}},{c:"First gate: CAN USE on the warehouse, a workspace permission.",on:"w",f:"a>w",ok:"w"},{c:"Second gate: USE CATALOG is missing, so the query stops here.",on:"c",f:"w>c",bad:"c",s:{c:"no USE CATALOG"}},{c:"Grant USE CATALOG and USE SCHEMA on the parents.",on:"c s",ok:"c s",s:{c:"USE CATALOG",s:"USE SCHEMA"}},{c:"Every gate is open, and only for this schema.",on:"w c s t",f:"w>c c>s s>t",ok:"t"}]},

{s:6,id:"abac",t:"Mask at scale with tags and policies",d:"data-governance/unity-catalog/abac/policies",m:"ABAC|governed tag|CREATE POLICY|row filter|column mask|MATCH COLUMNS",
say:["Setting a mask on each table does not scale. With attribute-based access control (ABAC) you tag columns with a governed tag, such as `pii`, and write one policy on the catalog or schema. It applies to every matching column, including tables created next year.","A policy points to a function that does the masking or filtering, says who it applies to, and lists who is exempt. Table owners cannot remove a policy set above them."],
pick:[["Hundreds of tables with PII","ABAC policy on a governed tag"],["One table, one column","SET MASK on that column"],["Users see only their own region","Row filter"],["Pipeline must read real values","Exempt its service principal"]],
code:`CREATE FUNCTION gov.rules.mask(v STRING) RETURNS STRING
RETURN '***';

CREATE POLICY mask_pii ON CATALOG prod
COLUMN MASK gov.rules.mask
TO \`account users\` EXCEPT \`privacy_team\`
FOR TABLES
MATCH COLUMNS has_tag('pii') AS c
ON COLUMN c;`,
trap:"Tagging the table does not mask its columns. MATCH COLUMNS looks for tags on the columns themselves.",
n:["p|0,1|eng|Policy on catalog|mask columns tagged pii","t1|2,0|s|customers.email|tag: pii","t2|2,1|s|orders.amount|no tag","t3|2,2|s|leads.phone|created later","a|4,0|who|Analyst|","v|4,2|who|Privacy team|exempt"],
e:["p>t1","p>t3","t1>a","t3>a","t1>v"],
st:[{c:"One policy on the catalog: mask every column tagged pii.",on:"p"},{c:"The tagged email column is masked. The amount column has no tag and is untouched.",on:"p t1 t2",f:"p>t1"},{c:"An analyst sees stars.",on:"t1 a",f:"t1>a",s:{a:"***"}},{c:"The privacy team is exempt and sees the real value.",on:"t1 v",f:"t1>v",s:{v:"ann@mail.com"}},{c:"Months later a new table arrives with a tagged column.",on:"t3",s:{t3:"tag: pii"}},{c:"It is masked from the first query, with no new code.",on:"p t3 a",f:"p>t3 t3>a",ok:"t3"}]},

{s:6,id:"anonymize",t:"Anonymize or pseudonymize",d:"data-governance/unity-catalog/abac/common-patterns",m:"anonymi|pseudonymi|hash|tokeniz|suppress|generaliz",
say:["Pseudonymization swaps an identifier for a stand-in that can still be linked. Hashing with a secret salt and tokenization with a lookup table both do this. Joins still work, and so does re-identification for whoever holds the salt or the table.","Anonymization removes the link for good. Suppression deletes the value and generalization blurs it, for example age 37 becomes 30-39. Choose by asking whether anyone needs to join on it, or get the original back."],
pick:[["Join tables without showing emails","Salted hash"],["Authorized staff must recover the value","Tokenization with a protected lookup"],["Statistics by age group","Generalization"],["Nobody needs the field","Suppression"]],
code:`SELECT
  sha2(concat(secret('privacy', 'salt'), lower(email)), 256)
                              AS customer_key,  -- hash
  floor(age / 10) * 10        AS age_band,      -- generalize
  left(zip, 3)                AS zip3,          -- generalize
  NULL                        AS phone          -- suppress
FROM silver.customers;`,
trap:"An unsalted hash of an email or phone number can be reversed by hashing every likely value. Look for the salt.",
n:["r|0,1|src|ann@mail.com, 37|","h|2,0|eng|Salted hash|","k|2,1|eng|Token table|","g|2,2|eng|Generalize|","o1|4,0|s|a91f...|","o2|4,1|s|TOK-5512|","o3|4,2|g|30-39|"],
e:["r>h","r>k","r>g","h>o1","k>o2","g>o3"],
st:[{c:"One record holds an email address and an age.",on:"r"},{c:"A salted hash gives the same key every time, so tables still join.",on:"h o1",f:"r>h h>o1",ok:"o1"},{c:"A token means nothing by itself. A protected table maps it back.",on:"k o2",f:"r>k k>o2",ok:"o2"},{c:"Both can be linked back to Ann, so both are pseudonymization.",on:"o1 o2"},{c:"An age band cannot be turned back into 37. That is anonymization.",on:"g o3",f:"r>g g>o3",ok:"o3"}]},

{s:6,id:"pii-pipeline",t:"Detect and mask PII in pipelines",d:"data-governance/unity-catalog/data-classification",m:"PII|Data Classification|sensitive|class\\.",
say:["New columns arrive all the time, so masking cannot depend on someone remembering to tag them. Data classification scans tables, recognizes common kinds of personal data and can tag the columns automatically. An ABAC policy on those tags does the masking.","This covers batch tables, streaming tables and materialized views alike. Watch the pipeline's own identity: if it is masked when it reads silver, it writes stars into gold for everyone."],
pick:[["New feeds every week","Classification with auto-tagging, plus a policy"],["Gold holds masked values for all users","Exempt the pipeline identity, then full refresh"],["Raw zone with PII","Restrict the schema to the pipeline and a few people"]],
code:`-- policy exempts the identity that runs the pipeline
CREATE POLICY mask_email ON CATALOG prod
COLUMN MASK gov.rules.mask
TO \`account users\`
EXCEPT \`etl-service-principal\`, \`privacy_team\`
FOR TABLES
MATCH COLUMNS has_tag('class.email_address') AS c
ON COLUMN c;`,
trap:"If a materialized view shows masked data to everyone, the mask was applied during refresh. Changing the reader's permissions will not fix it.",
n:["f|0,1|src|New feed|","t|1,1|b|Streaming table|contact_1 column","dc|1,2|eng|Classification|","pl|2,1|eng|Pipeline identity|","g|3,1|g|Gold view|","u|4,0|who|Analyst|","p|4,2|who|Privacy team|"],
e:["f>t","t>dc","t>pl","pl>g","g>u","g>p"],
st:[{c:"A new feed lands with an oddly named column that holds emails.",on:"f t",f:"f>t"},{c:"Classification recognizes the content and tags the column.",on:"dc t",f:"t>dc",s:{t:"tag: email_address"},ok:"dc"},{c:"If the policy also masks the pipeline, stars are written into gold.",on:"pl g",f:"t>pl pl>g",bad:"g",s:{g:"*** stored"}},{c:"Exempt the pipeline identity and run a full refresh.",on:"pl g",f:"t>pl pl>g",s:{pl:"exempt",g:"real values stored"},ok:"pl"},{c:"Now the mask applies when people read: stars for analysts, real values for the privacy team.",on:"u p",f:"g>u g>p",s:{u:"***",p:"ann@mail.com"},ok:"u p"}]},

{s:6,id:"purging",t:"Delete data for good",d:"ldp/gdpr",m:"GDPR|erasure|purge|PURGE|VACUUM|retention",
say:["`DELETE` makes rows disappear from queries, not from storage. Old files stay for time travel, and with deletion vectors even the current file still contains the row. A right-to-erasure request needs the bytes gone.","The sequence is: delete, purge deletion vectors with `REORG`, wait out the retention period, then `VACUUM`. Do it in bronze, silver and gold. For rows that must expire after a set time, automatic time-to-live on managed tables runs all three steps for you. Streaming readers of the source must be told how to handle the delete."],
pick:[["Deletion vectors are on","REORG TABLE ... APPLY (PURGE) before VACUUM"],["Shorter window for compliance","Set delta.deletedFileRetentionDuration"],["Pass deletes downstream","Change data feed, or AUTO CDC deletes"],["Streaming reader breaks after a delete","skipChangeCommits, and delete in the target too"]],
code:`DELETE FROM silver.users WHERE user_id = 42;

REORG TABLE silver.users APPLY (PURGE);

ALTER TABLE silver.users SET TBLPROPERTIES
  ('delta.deletedFileRetentionDuration' = '7 days');

VACUUM silver.users;   -- after the retention period`,
trap:"VACUUM straight after DELETE removes nothing useful: the files are still inside the retention period.",
n:["d|0,1|eng|DELETE|","r|1,1|eng|REORG PURGE|","w|2,1|doc|Retention period|7 days","v|3,1|eng|VACUUM|","s|4,1|src|Storage|user 42 present","q|0,0|who|Query|sees user 42"],
e:["q>d","d>r","r>w","w>v","v>s"],
st:[{c:"User 42 asks to be erased.",on:"q s"},{c:"After DELETE, queries no longer return the user. The bytes are still there.",on:"d q s",s:{q:"no user 42"},bad:"s"},{c:"REORG rewrites the files without the marked rows.",on:"r",f:"d>r",s:{s:"in old files only"}},{c:"The old files are kept until the retention period ends.",on:"w",f:"r>w"},{c:"VACUUM then removes them, and the data is physically gone.",on:"v s",f:"w>v v>s",s:{s:"user 42 gone"},ok:"s"}]},

{s:7,id:"tags",t:"Make data easy to find with tags and comments",d:"database-objects/tags",m:"\\btags?\\b|COMMENT|discover|description",
say:["Comments explain. They are free text on a catalog, schema, table or column, and search uses them. AI can draft them for you to review.","Tags classify. They are key-value pairs such as `domain = finance`, so people can filter and policies can act on them. Governed tags add control over which values are allowed and who may assign them."],
pick:[["Explain what a column means","Comment"],["List all finance tables","Tag, then filter"],["Only approved values such as pii levels","Governed tag"],["Report on tagged columns","information_schema.column_tags"]],
code:`COMMENT ON TABLE main.gold.sales IS
  'One row per order line, refunds removed.';
ALTER TABLE main.gold.sales
  ALTER COLUMN net COMMENT 'Net amount in EUR';

ALTER TABLE main.gold.sales SET TAGS ('domain' = 'finance');
ALTER TABLE main.gold.sales
  ALTER COLUMN email SET TAGS ('pii' = 'email');`,
trap:"A naming convention or table property is not a discovery feature. If the goal is filtering and search, the answer is tags and comments.",
n:["u|0,1|who|Analyst|finance data?","s|1,1|eng|Search|","t1|3,0|g|tbl_x7|","t2|3,2|src|tbl_q2|","ok|4,1|doc|Policies|"],
e:["u>s","s>t1","s>t2","t1>ok"],
st:[{c:"An analyst needs finance data, but the table names say nothing.",on:"u t1 t2",bad:"t1 t2"},{c:"A comment explains the table in plain words.",on:"t1",s:{t1:"Net sales by order line"}},{c:"A tag puts it in a category.",on:"t1",s:{t1:"domain = finance"},ok:"t1"},{c:"Now searching by tag finds it at once.",on:"u s t1",f:"u>s s>t1",off:"t2",ok:"t1"},{c:"Governed tags can also drive access policies.",on:"t1 ok",f:"t1>ok",ok:"ok"}]},

{s:7,id:"inheritance",t:"How permissions flow down",d:"data-governance/unity-catalog/access-control/permissions-concepts",m:"inherit|future (tables|objects|schemas)|MANAGE|BROWSE|USE (CATALOG|SCHEMA)|owner",
say:["Unity Catalog objects are nested: metastore, catalog, schema, then tables, views, volumes and functions. A privilege granted on a catalog or schema applies to everything inside it, including things created later.","There is no DENY. You cannot grant on the catalog and then block one table, so grant at the lowest level that covers the need. `MANAGE` lets a group handle grants without owning the object."],
pick:[["All tables in a schema, now and later","Grant on the schema"],["Everything except one table","Move that table, or grant more narrowly"],["Delegate access management","MANAGE on the schema"],["Revoked on the table, access remains","Look for the grant higher up"]],
code:`GRANT USE CATALOG, USE SCHEMA, SELECT
  ON CATALOG sales TO \`analysts\`;

CREATE TABLE sales.forecast.q4 (...);
-- analysts can already read it

SHOW GRANTS \`analysts\` ON TABLE sales.forecast.q4;`,
trap:"Revoking SELECT on a table does nothing if the privilege was inherited from the catalog. Revoke it where it was granted.",
n:["g|0,1|who|analysts|","c|1,1|eng|Catalog sales|","s1|2,0|doc|Schema orders|","s2|2,2|doc|Schema forecast|","t1|4,0|g|Table 2025|","t2|4,2|g|Table q4|"],
e:["g>c","c>s1","c>s2","s1>t1","s2>t2"],
st:[{c:"SELECT is granted once, on the catalog.",on:"g c",f:"g>c",s:{c:"SELECT granted"}},{c:"It flows down to every schema and table inside.",on:"c s1 t1",f:"c>s1 s1>t1",ok:"t1",s:{t1:"readable"}},{c:"A new schema and table are created next week.",on:"s2 t2",s:{s2:"new",t2:"new"}},{c:"They inherit the grant immediately.",on:"c s2 t2",f:"c>s2 s2>t2",s:{t2:"readable"},ok:"t2"},{c:"Revoking on the table changes nothing, because the grant lives on the catalog.",on:"t2 c",s:{t2:"still readable"},bad:"t2"}]},

{s:8,id:"diagnose",t:"Know where to look when a run fails",d:"optimizations/spark-ui-guide/failing-spark-jobs",m:"Spark UI|cluster log|driver log|stage|executor|diagnos|OutOfMemory|OOM",
say:["Choose the tool by the question. The Spark UI shows stages, tasks, skew and spill on classic compute. The query profile does that job for SQL warehouses and serverless, where there is no Spark UI. Driver and executor logs hold the stack trace. System tables show patterns across many runs.","For an out-of-memory error, first decide who ran out. The driver usually fails because of `collect()` or a huge broadcast. An executor usually fails because of skew or oversized partitions."],
pick:[["One slow task in a stage","Spark UI: skew"],["Slow statement on serverless","Query profile"],["Python exception","Driver log, or the task output"],["How often has this failed this month","system.lakeflow"],["Cluster failed to start","Compute event log"]],
code:`-- which failure reasons are most common?
SELECT termination_code, count(*) AS runs
FROM system.lakeflow.job_task_run_timeline
WHERE result_state IN ('FAILED', 'ERROR', 'TIMED_OUT')
  AND period_start_time >= current_date() - 7
GROUP BY ALL ORDER BY runs DESC;`,
trap:"If the question says serverless, an answer that opens the Spark UI is wrong.",
n:["f|2,1|b|Failed run|","s|0,0|eng|Spark UI|classic compute","q|4,0|eng|Query profile|serverless, SQL","l|0,2|eng|Logs|stack trace","t|4,2|doc|System tables|all runs"],
e:["f>s","f>q","f>l","f>t"],
st:[{c:"A run failed. The right tool depends on the question.",on:"f",bad:"f"},{c:"On classic compute, the Spark UI shows one task running far longer than the rest.",on:"s",f:"f>s",s:{s:"skewed task"}},{c:"On serverless there is no Spark UI. Use the query profile.",on:"q",f:"f>q",s:{q:"slow operator"}},{c:"For an exception, the logs hold the stack trace.",on:"l",f:"f>l",s:{l:"KeyError, line 88"}},{c:"To see whether this happens often, query the system tables.",on:"t",f:"f>t",s:{t:"9 times this week"},ok:"t"}]},

{s:8,id:"repair",t:"Repair a failed job run",d:"jobs/repair-job-failures",m:"repair|parameter override|rerun|latest_repair_id",
say:["A repair runs only the tasks that failed and the ones that depend on them, inside the same run. Tasks that succeeded are not repeated, which saves time and avoids loading data twice.","The repair uses the current job settings, so fix the code or the parameter first. The task graph must stay the same: you cannot add tasks before a repair. You can override parameters for the repair alone, for instance to correct a wrong date."],
pick:[["One of eight tasks failed","Repair run"],["Failed because of a wrong parameter","Repair with a parameter override"],["Input data changed for every task","A new run"],["Second repair through the API","Include latest_repair_id"]],
code:`databricks jobs repair-run --json '{
  "run_id": 455644833,
  "rerun_all_failed_tasks": true,
  "job_parameters": {"run_date": "2026-10-25"}
}'`,
trap:"Running the whole job again repeats the tasks that succeeded. If one of them appends data, you now have duplicates.",
n:["a|0,1|b|ingest|","b|2,0|s|clean_a|","c|2,2|s|clean_b|","d|4,1|g|publish|"],
e:["a>b","a>c","b>d","c>d"],
st:[{c:"clean_b fails, so publish is skipped.",on:"a b c d",s:{a:"done",b:"done",c:"failed",d:"skipped"},ok:"a b",bad:"c"},{c:"Fix the cause first: the code, or a wrong parameter.",on:"c",s:{c:"fixed"}},{c:"Repair keeps the results that are already good.",on:"a b",ok:"a b",s:{a:"kept",b:"kept"}},{c:"Only clean_b runs again.",on:"c",f:"a>c",s:{c:"rerun"},ok:"c"},{c:"Then publish runs, and the original run turns green.",on:"d",f:"b>d c>d",s:{d:"done"},ok:"a b c d"}]},

{s:8,id:"deploy",t:"Deploy with bundles",d:"dev-tools/bundles/deployment-modes",m:"bundle (deploy|validate|run)|target|mode: (dev|prod)|run_as",
say:["Three commands do most of the work: `validate` checks the configuration, `deploy` creates or updates the resources in a target, and `run` starts a job or pipeline.","Target modes set safe defaults. Development mode adds your name to resources and pauses schedules, so several people can deploy without clashing. Production mode checks that the setup is fit for production, and `run_as` makes it run as a service principal."],
pick:[["Try a change without touching others","mode: development"],["Same job, different catalog","Variables per target"],["Production must not run as a person","run_as a service principal"],["Undo a bad release","Check out the last good commit and deploy again"]],
code:`databricks bundle validate -t dev
databricks bundle deploy   -t dev
databricks bundle run nightly_orders -t dev

# after review and merge, from CI
databricks bundle deploy   -t prod`,
trap:"A schedule that never fires in dev is not a bug. Development mode pauses it on purpose.",
n:["y|0,1|doc|Bundle|","v|1,1|eng|validate|","d|3,0|src|dev|","p|3,2|g|prod|","j1|4,0|src|[dev ann] orders|","j2|4,2|g|orders|"],
e:["y>v","v>d","v>p","d>j1","p>j2"],
st:[{c:"validate catches broken references before anything changes.",on:"y v",f:"y>v",ok:"v"},{c:"Deploying to dev creates a personal copy of the job.",on:"d j1",f:"v>d d>j1"},{c:"Its schedule is paused, so it cannot run by surprise.",on:"j1",s:{j1:"schedule paused"}},{c:"After review, the same bundle goes to prod.",on:"p j2",f:"v>p p>j2",ok:"j2"},{c:"There it has its real name and schedule, and runs as a service principal.",on:"j2",s:{j2:"service principal"},ok:"j2"}]},

{s:8,id:"git",t:"CI/CD with Git folders",d:"repos/ci-cd",m:"Git folder|Repos|CI/CD|GitHub Actions|pull request|OIDC|branch",
say:["A Git folder is a clone of a repository inside the workspace. Each developer has their own, works on a branch, and opens a pull request at the Git provider.","For production you can keep one Git folder that only automation updates: after a merge, CI calls the Repos API to pull the main branch. That moves code, not job definitions. When jobs and pipelines must be deployed too, use a bundle."],
pick:[["Notebooks and code only","Production Git folder updated by CI"],["Code plus jobs and pipelines","Bundle deployed by CI"],["CI logs in without stored secrets","OIDC federation with a service principal"],["Two people editing one folder","Separate Git folders, one per person"]],
code:`# GitHub Actions step, after a merge to main
databricks repos update /Workspace/Production/etl \\
  --branch main`,
trap:"Updating a Git folder does not change a job's schedule, cluster or tasks. Only a deployment does.",
n:["d|0,1|who|Developer|own Git folder","b|1,1|doc|Feature branch|","pr|2,1|eng|Pull request|","m|3,1|s|main|","p|4,0|g|Production folder|","j|4,2|g|Jobs, pipelines|"],
e:["d>b","b>pr","pr>m","m>p","m>j"],
st:[{c:"Work happens on a branch in the developer's own Git folder.",on:"d b",f:"d>b"},{c:"A pull request runs the tests and gets a review.",on:"pr",f:"b>pr",s:{pr:"tests passed"},ok:"pr"},{c:"Merging updates main, which starts the CI workflow.",on:"m",f:"pr>m"},{c:"CI tells the production Git folder to pull main. The code is live.",on:"m p",f:"m>p",ok:"p"},{c:"Job definitions are not part of that. A bundle deploy handles them.",on:"m j",f:"m>j",s:{j:"bundle deploy"},ok:"j"}]},

{s:9,id:"layout",t:"Lay out large tables",d:"tables/tune-file-size",m:"file size|small files|compaction|layout|grain|optimizeWrite|autoCompact",
say:["Good layout means each query opens few files, and the files are a healthy size. Decide on the grain first: what does one row mean? Then look at how the table is filtered and joined, and cluster on those columns.","Too many small files slow every read. Optimized writes and auto compaction prevent them, and `OPTIMIZE` repairs them. Below 100 TB, use liquid clustering rather than partitions."],
pick:[["Fact table joined on customer_id, filtered by date","Cluster by both"],["Thousands of tiny files from streaming","Optimized writes, auto compaction, OPTIMIZE"],["Table over 100 TB","Test liquid clustering first, then consider partitions"],["Dimension of a few MB","Leave it alone"]],
code:`CREATE TABLE gold.fact_sales (
  order_line_id BIGINT, customer_id BIGINT,
  sale_date DATE, net DECIMAL(18,2)
) CLUSTER BY (sale_date, customer_id);

DESCRIBE DETAIL gold.fact_sales;  -- numFiles, sizeInBytes
OPTIMIZE gold.fact_sales;`,
trap:"Partitioning by timestamp makes a partition for every second. If you must partition, use a date.",
n:["w|0,1|src|Streaming writes|","s|1,1|b|9,000 small files|","o|2,1|eng|OPTIMIZE|","g|3,1|g|40 even files|clustered","q|4,1|who|Query|"],
e:["w>s","s>o","o>g","g>q"],
st:[{c:"A stream writes a few small files every minute.",on:"w s",f:"w>s"},{c:"A query now has to open thousands of them.",on:"s q",bad:"q",s:{q:"slow"}},{c:"OPTIMIZE merges them and clusters by date and customer.",on:"o",f:"s>o o>g"},{c:"The files are similar in size, with related rows together.",on:"g",ok:"g"},{c:"The same query reads two files instead of nine thousand.",on:"g q",f:"g>q",s:{q:"2 files read"},ok:"q"}]},

{s:9,id:"dimensional",t:"Model for analytics with metric views",d:"uc-semantics/metric-views/",m:"metric view|MEASURE\\(|star schema|dimension(al)?|fact table|SCD",
say:["Gold tables usually follow a star schema: a fact table with one row per event, and dimensions that describe it. Analysts understand it and the engine joins it efficiently.","Two features sit on top. A metric view defines measures such as net revenue once, and they stay correct however you group them. A materialized view stores a computed result so dashboards load quickly. They solve different problems and are often used together."],
pick:[["Dashboards disagree on 'net revenue'","Metric view"],["Dashboard repeats a heavy join","Materialized view"],["Both problems at once","Both features together"],["Reports as of a past date","SCD Type 2 dimension"]],
code:`CREATE VIEW gold.sales_metrics WITH METRICS LANGUAGE YAML AS $$
version: 1.1
source: main.gold.fact_sales
fields:              # also called dimensions
  - name: region
    expr: region
measures:
  - name: net_revenue
    expr: SUM(gross - refund)
$$;

SELECT region, MEASURE(net_revenue)
FROM gold.sales_metrics GROUP BY region;`,
trap:"Averaging pre-computed daily averages gives wrong totals. A metric view recalculates the ratio at the level you ask for.",
n:["f|0,1|g|fact_sales|","d1|0,0|s|dim_customer|","d2|0,2|s|dim_product|","mv|2,2|eng|Materialized view|speed","me|2,0|eng|Metric view|one definition","a|4,0|who|Dashboard A|","b|4,2|who|Dashboard B|"],
e:["d1>f","d2>f","f>me","f>mv","me>a","me>b","mv>b"],
st:[{c:"A star schema: one fact table and the dimensions that describe it.",on:"f d1 d2",f:"d1>f d2>f"},{c:"Two dashboards each write their own net revenue SQL, and disagree.",on:"a b",bad:"a b",s:{a:"1.20M",b:"1.31M"}},{c:"A metric view defines net revenue once.",on:"me",f:"f>me"},{c:"Both dashboards now use the same definition.",on:"me a b",f:"me>a me>b",s:{a:"1.24M",b:"1.24M"},ok:"a b"},{c:"A materialized view stores the heavy join, so the dashboard is fast as well.",on:"mv b",f:"f>mv mv>b",ok:"mv"}]}
);
