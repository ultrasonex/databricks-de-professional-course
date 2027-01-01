// Lesson format: s section, id, t title, d docs path, m regex that picks matching questions,
// say paragraphs, pick [situation, choice], code, trap, n nodes "id|col,row|kind|label|note", e edges, st animation steps.
window.LESSONS = [
{s:1,id:"bundles",t:"Structure a project as a bundle",d:"dev-tools/bundles/settings",m:"bundle.*(include|src/|structure|project|folder)|databricks\\.yml",
say:["A Declarative Automation Bundle (formerly Databricks Asset Bundle) is a Git folder that holds your code and the definitions of the jobs and pipelines that run it. One `databricks.yml` sits at the root. Everything else is pulled in through its `include` list.","Put reusable logic in a Python package under `src/`, job and pipeline definitions under `resources/`, and tests under `tests/`. Notebooks stay thin and import from the package, so the same function can be unit tested on a laptop and run in production."],
pick:[["Logic shared by many jobs","A package under src/, not copied notebooks or %run"],["A new resource file is ignored on deploy","Check that an include pattern matches its name"],["Different catalog per environment","A variable overridden in each target"]],
code:`# databricks.yml
bundle:
  name: orders
include:
  - resources/*.yml
variables:
  catalog:
    default: dev
targets:
  dev:  {mode: development, default: true}
  prod:
    mode: production
    variables: {catalog: prod}`,
trap:"A second databricks.yml in a subfolder starts a separate bundle. It is not merged into the first one.",
n:["src|0,0|doc|src/|Python package","res|0,1|doc|resources/|jobs, pipelines","tst|0,2|doc|tests/|pytest","yml|2,1|eng|databricks.yml|one per bundle","dev|4,0|src|dev|","prod|4,2|g|prod|"],
e:["src>yml","res>yml","tst>yml","yml>dev","yml>prod"],
st:[{c:"Code, job definitions and tests live side by side in one Git folder.",on:"src res tst"},{c:"The include list in databricks.yml pulls the resource files into a single bundle.",on:"yml res",f:"res>yml"},{c:"The package under src/ is built and shipped with the bundle, so every job imports the same code.",on:"src yml",f:"src>yml"},{c:"Tests run against the package before anything is deployed.",on:"tst",ok:"tst",f:"tst>yml"},{c:"Deploying to dev uses the dev target's settings.",on:"dev yml",f:"yml>dev",s:{dev:"catalog = dev"}},{c:"The same files deploy to prod. Only the target's overrides change.",on:"prod yml",f:"yml>prod",s:{prod:"catalog = prod"},ok:"prod"}]},

{s:1,id:"dependencies",t:"Fix library and dependency failures",d:"compute/serverless/dependencies",m:"wheel|PyPI|librar|dependenc.*(install|conflict)|index-url|requirements",
say:["Where you declare a library depends on where the code runs. Serverless jobs use an environment spec with a `dependencies` list. Pipelines have their own environment setting. Classic job compute takes libraries on the task. Bundles can build your wheel and attach it for you.","When something fails, read the install output first, then narrow it down: is the package missing, is the version in conflict with the runtime, or is an old cached build still in use? Pin versions so that today's working run is also next month's."],
pick:[["Private package on serverless","Set the index URL in the dependency spec; init scripts are not available"],["Rebuilt wheel, old behavior","Raise the version number so the cached environment is not reused"],["Source archive fails to build","Provide a prebuilt wheel instead"]],
code:`# a serverless task inside a bundle job
environments:
  - environment_key: default
    spec:
      environment_version: "4"
      dependencies:
        - ../dist/*.whl
        - requests==2.32.3`,
trap:"Rebuilding a wheel under the same version number can leave the old code running from a cached environment.",
n:["pypi|0,0|src|PyPI|public index","whl|0,1|doc|Local wheel|v1.4.0","sd|0,2|src|Source archive|needs a build","env|2,1|eng|Environment|resolves versions","job|4,1|g|Task|"],
e:["pypi>env","whl>env","sd>env","env>job"],
st:[{c:"Dependencies can come from an index, a wheel you built, or a source archive.",on:"pypi whl sd"},{c:"The environment resolves every version before your code starts.",on:"env",f:"pypi>env whl>env sd>env"},{c:"A source archive must be compiled first. Missing build tools make it fail here.",on:"sd env",bad:"sd"},{c:"You fix a bug and rebuild the wheel, but keep the same version.",on:"whl",s:{whl:"v1.4.0, new code"}},{c:"The cached environment sees 1.4.0 again, so the old code still runs.",on:"env job",bad:"job",f:"env>job",s:{job:"old behavior"}},{c:"Raise the version and the environment is rebuilt with the fix.",on:"whl env job",s:{whl:"v1.4.1",job:"fixed"},f:"whl>env env>job",ok:"job"}]},

{s:1,id:"udfs",t:"Choose the right kind of UDF",d:"udf/unity-catalog",m:"UDF|user-defined|CREATE FUNCTION",
say:["Use built-in functions whenever they can do the job: Spark can optimize them and Photon can run them. When you need custom logic, the choice is about speed, sharing and governance.","A plain Python UDF handles one row at a time. A Pandas UDF receives batches through Arrow, which is much faster for numeric or vectorized work. A Unity Catalog function is stored in a schema, so other teams and SQL warehouses can call it, and access is controlled with `EXECUTE`."],
pick:[["Simple expression reused in SQL","SQL UDF in Unity Catalog"],["Vectorized scoring over many rows","Pandas UDF"],["Expensive model loaded once, then many batches","Iterator Pandas UDF"],["Shared across workspaces with access control","Unity Catalog function plus GRANT EXECUTE"]],
code:`CREATE FUNCTION main.tools.mask_email(e STRING)
RETURNS STRING
RETURN regexp_replace(e, '^[^@]+', '***');

GRANT EXECUTE ON FUNCTION main.tools.mask_email
  TO \`analysts\`;`,
trap:"A function registered with spark.udf.register lives only in that Spark session. It cannot be governed or shared.",
n:["rows|0,1|src|Rows|","py|2,0|eng|Python UDF|row by row","pd|2,1|eng|Pandas UDF|Arrow batches","uc|2,2|eng|UC function|stored, governed","one|4,0|src|One notebook|","fast|4,1|s|Fast scoring|","all|4,2|g|Every team|"],
e:["rows>py","rows>pd","rows>uc","py>one","pd>fast","uc>all"],
st:[{c:"The same rows can go through three kinds of custom function.",on:"rows py pd uc"},{c:"A Python UDF crosses into Python for every row. Simple, but slow on large tables.",on:"py one",f:"rows>py py>one",s:{one:"slow at scale"}},{c:"A Pandas UDF moves whole batches at once, so the overhead is shared.",on:"pd fast",f:"rows>pd pd>fast",ok:"fast"},{c:"A Unity Catalog function is stored in a schema and governed by EXECUTE.",on:"uc all",f:"rows>uc uc>all",ok:"all"},{c:"Session functions vanish when the session ends, so they are no use to other teams.",on:"py one",bad:"one",s:{one:"session only"}}]},

{s:1,id:"autoloader",t:"Build streaming pipelines with Auto Loader",d:"ldp/concepts/streaming-tables",m:"Auto Loader|cloudFiles|read_files",
say:["Auto Loader finds new files in cloud storage and processes each one exactly once. It remembers what it has seen, so you never track file names yourself. In a Lakeflow pipeline you get it by reading with `STREAM read_files(...)` or the `cloudFiles` format into a streaming table.","It infers a schema and stores it. What happens when a new column appears is decided by the schema evolution mode."],
pick:[["Add new columns automatically","addNewColumns: the stream stops once, then restarts with the new schema"],["Never stop, keep surprises for review","rescue: unexpected data goes to _rescued_data"],["Strict contract","failOnNewColumns"],["Millions of files, slow listing","File events, instead of listing directories"]],
code:`CREATE OR REFRESH STREAMING TABLE bronze_orders
AS SELECT *, _metadata.file_path AS source_file
FROM STREAM read_files(
  '/Volumes/main/landing/orders/',
  format => 'json',
  schemaEvolutionMode => 'rescue'
);`,
trap:"addNewColumns does not mean 'never fails'. The stream fails on purpose, records the new schema, and works after a restart.",
n:["f1|0,0|src|Known file|already loaded","f2|0,1|src|New file|","f3|0,2|src|Extra column|","al|2,1|eng|Auto Loader|tracks files","br|4,0|b|Bronze table|","rs|4,2|doc|_rescued_data|"],
e:["f1>al","f2>al","f3>al","al>br","al>rs"],
st:[{c:"Files land in cloud storage. One of them was loaded in an earlier run.",on:"f1 f2 f3"},{c:"Auto Loader checks its record of files and skips the one it has seen.",on:"f1 al",off:"f1",s:{f1:"skipped"}},{c:"The new file is read once and lands in bronze.",on:"f2 al br",f:"f2>al al>br",ok:"br"},{c:"Another file arrives with a column nobody expected.",on:"f3 al",f:"f3>al"},{c:"In rescue mode the known columns load and the surprise is kept in _rescued_data.",on:"al br rs",f:"al>br al>rs",ok:"rs"}]},

{s:1,id:"jobs",t:"Automate ETL with Lakeflow Jobs",d:"jobs/automate",m:"Jobs? (API|CLI|UI)|run-now|jobs create|depends_on|schedule|job parameter",
say:["A job is a graph of tasks. You can define it in the UI, through the REST API, with the CLI, or in a bundle. The result is the same object, so the exam asks which route fits the situation.","`jobs/create` saves a definition. `jobs/run-now` starts a saved job, with parameter overrides if you want them. `jobs/runs/submit` runs something once without saving a job."],
pick:[["Trigger an existing job with a different date","run-now with job_parameters"],["One-off run, nothing saved","runs/submit"],["Start when files land","File arrival trigger"],["Repeatable across environments","A bundle, not clicks in the UI"]],
code:`databricks jobs run-now --json '{
  "job_id": 123,
  "job_parameters": {"run_date": "2026-10-25"}
}'

# inside a notebook task
run_date = dbutils.widgets.get("run_date")`,
trap:"jobs/create does not run anything. It only stores the definition and returns a job_id.",
n:["ui|0,0|who|UI|","api|0,1|doc|REST API|","cli|0,2|doc|CLI|","job|1,1|eng|Job|saved definition","a|2,1|b|ingest|","b|3,0|s|clean_a|","c|3,2|s|clean_b|","d|4,1|g|publish|"],
e:["ui>job","api>job","cli>job","job>a","a>b","a>c","b>d","c>d"],
st:[{c:"UI, API and CLI are three doors to the same job definition.",on:"ui api cli job",f:"ui>job api>job cli>job"},{c:"A run starts with the tasks that depend on nothing.",on:"job a",f:"job>a",s:{a:"running"}},{c:"When ingest succeeds, both cleaning tasks start in parallel.",on:"a b c",f:"a>b a>c",s:{a:"done",b:"running",c:"running"},ok:"a"},{c:"publish waits until everything it depends on has succeeded.",on:"b c d",f:"b>d c>d",s:{b:"done",c:"done",d:"running"},ok:"b c"},{c:"The run is complete, with one status per task.",on:"a b c d",s:{d:"done"},ok:"a b c d"}]},

{s:1,id:"st-mv",t:"Streaming table or materialized view",d:"ldp/concepts/materialized-views",m:"materialized view|streaming table",
say:["A streaming table reads each input row once and appends the result. It is right for ingestion and for sources that only grow, and it keeps data even after the source has thrown it away.","A materialized view always equals its query over the current source. If yesterday's rows change, the totals change too. On serverless compute it refreshes incrementally when the query allows, and recomputes when it cannot."],
pick:[["Ingest Kafka or files with low latency","Streaming table"],["Totals that must reflect late corrections","Materialized view"],["Source keeps data only 7 days","Streaming table, because a recompute would lose history"],["Dashboards reading a heavy join","Materialized view"]],
code:`CREATE OR REFRESH STREAMING TABLE bronze AS
SELECT * FROM STREAM read_files('/Volumes/main/raw/orders');

CREATE OR REFRESH MATERIALIZED VIEW daily_sales AS
SELECT order_date, sum(amount) AS total
FROM silver_orders GROUP BY order_date;`,
trap:"Late corrections to old rows never reach an aggregate built as a plain streaming table, because those rows were already processed.",
n:["src|0,1|src|Orders|","st|2,0|eng|Streaming table|each row once","mv|2,2|eng|Materialized view|matches its query","r1|4,0|b|Total|","r2|4,2|g|Total|"],
e:["src>st","src>mv","st>r1","mv>r2"],
st:[{c:"Monday's order of 100 arrives.",on:"src",s:{src:"Mon: 100"}},{c:"Both objects process it and agree.",on:"st mv r1 r2",f:"src>st src>mv st>r1 mv>r2",s:{r1:"Mon: 100",r2:"Mon: 100"}},{c:"On Tuesday, Monday's order is corrected to 80.",on:"src",s:{src:"Mon: 100, now 80"}},{c:"The streaming table has already consumed that row, so its total stays wrong.",on:"st r1",bad:"r1"},{c:"The materialized view refreshes to match the source as it is now.",on:"mv r2",f:"src>mv mv>r2",s:{r2:"Mon: 80"},ok:"r2"}]},

{s:1,id:"autocdc",t:"Apply changes with AUTO CDC",d:"ldp/cdc",m:"AUTO CDC|APPLY CHANGES|auto_cdc|scd_type|SEQUENCE BY",
say:["AUTO CDC (formerly APPLY CHANGES) takes a feed of inserts, updates and deletes and keeps a target table correct. You name the key, the column that gives the true order, and whether you want history.","SCD Type 1 keeps only the latest values. SCD Type 2 keeps every version, with `__START_AT` and `__END_AT` columns. Out-of-order events are handled by the sequence column, not by arrival order."],
pick:[["Only the current state matters","stored_as_scd_type = 1"],["Auditors need past values","stored_as_scd_type = 2"],["History only when salary changes","track_history_column_list"],["Source gives full snapshots, no change feed","create_auto_cdc_from_snapshot_flow"]],
code:`from pyspark import pipelines as dp
from pyspark.sql.functions import col, expr

dp.create_streaming_table("customers")
dp.create_auto_cdc_flow(
  target="customers", source="customers_cdc",
  keys=["id"], sequence_by=col("ts"),
  apply_as_deletes=expr("op = 'DELETE'"),
  except_column_list=["op", "ts"],
  stored_as_scd_type=2)`,
trap:"The target must be a streaming table that you create first. A hand-written MERGE also gets out-of-order events wrong unless you add that logic yourself.",
n:["e1|0,0|src|id 7, Oslo|ts 1","e2|0,1|src|id 7, Rome|ts 3","e3|0,2|src|id 7, Bern|ts 2, late","cdc|2,1|eng|AUTO CDC|key id, order ts","t1|4,0|s|SCD Type 1|","t2|4,2|g|SCD Type 2|"],
e:["e1>cdc","e2>cdc","e3>cdc","cdc>t1","cdc>t2"],
st:[{c:"Three changes for customer 7. The change with ts 2 arrives last.",on:"e1 e2 e3"},{c:"The first event creates the row.",on:"e1 cdc",f:"e1>cdc cdc>t1 cdc>t2",s:{t1:"Oslo",t2:"Oslo"}},{c:"ts 3 is newer, so the current value becomes Rome.",on:"e2 cdc t1 t2",f:"e2>cdc cdc>t1 cdc>t2",s:{t1:"Rome",t2:"Oslo, then Rome"}},{c:"ts 2 turns up late. Type 1 ignores it because Rome is newer.",on:"e3 cdc t1",f:"e3>cdc",ok:"t1"},{c:"Type 2 slots Bern into its proper place in history.",on:"cdc t2",f:"cdc>t2",s:{t2:"Oslo, Bern, Rome"},ok:"t2"}]},

{s:1,id:"ss-vs-sdp",t:"Structured Streaming or declarative pipelines",d:"ldp/concepts/",m:"Structured Streaming.*(pipeline|declarative)|declarative pipeline|imperative|notebook streaming|Lakeflow Pipelines|foreach_?batch_sink",
say:["Declarative pipelines (Lakeflow Pipelines) let you say what each table should contain. The platform works out the order, runs the checkpoints, retries failures and records data quality. You write far less code.","Structured Streaming gives you the controls: output mode, trigger, checkpoint location, custom sinks. Choose it when an operational constraint needs one of those controls, not by default."],
pick:[["Bronze to gold with quality rules and CDC","Declarative pipeline"],["Complete output mode to a custom sink","Structured Streaming in a job"],["Small team, little operations time","Declarative pipeline"],["Arbitrary custom state logic with precise trigger control","Structured Streaming"]],
code:`# declarative: describe the table
@dp.table
def silver():
    return spark.readStream.table("bronze").where("id IS NOT NULL")

# imperative: control the query
(df.writeStream.outputMode("complete")
   .option("checkpointLocation", path)
   .trigger(processingTime="1 minute")
   .foreachBatch(write_custom).start())`,
trap:"'More control' is not a benefit by itself. If the question asks for the least code or operations, the declarative option wins.",
n:["need|0,1|who|Requirement|","sdp|2,0|eng|Declarative pipeline|you say what","ss|2,2|eng|Structured Streaming|you say how","p|4,0|g|Managed for you|","q|4,2|s|Managed by you|"],
e:["need>sdp","need>ss","sdp>p","ss>q"],
st:[{c:"Start from the requirement, not from the tool.",on:"need",s:{need:"medallion, quality, CDC"}},{c:"A pipeline supplies ordering, retries, checkpoints and quality metrics.",on:"sdp p",f:"need>sdp sdp>p",s:{p:"order, retries, metrics"},ok:"p"},{c:"Now the requirement changes.",on:"need",s:{need:"complete mode, custom sink"}},{c:"Structured Streaming exposes output mode, trigger, sink and checkpoint.",on:"ss q",f:"need>ss ss>q",s:{q:"you set every option"},ok:"q"},{c:"The price of control is that recovery, monitoring and ordering are now your job.",on:"ss q"}]},

{s:1,id:"control-flow",t:"Branch and loop in a job",d:"jobs/tasks/if-else",m:"If/else|For each|run_if|Run if|taskValues|condition task",
say:["An If/else condition task compares two values and sends the run down one branch. A For each task runs a nested task once per item in a list, several at a time if you set the concurrency.","Tasks pass small values to each other with task values. The Run if setting on a task decides whether it starts after its parents fail, which is how you build cleanup and notification steps."],
pick:[["Quarantine only when bad rows exist","If/else on a task value"],["Same notebook for 40 countries","For each with concurrency"],["Cleanup whatever happened","Run if: All done"],["Alert when something broke","Run if: At least one failed"]],
code:`# in the check task
dbutils.jobs.taskValues.set(key="bad_rows", value=17)

# If/else condition
{{tasks.check.values.bad_rows}}  >  0

# For each input
["NO", "SE", "DK"]   # nested task reads {{input}}`,
trap:"A task skipped because its branch was not chosen is 'excluded', not failed. The job can still succeed.",
n:["chk|0,1|eng|check|","if|1,1|doc|If/else|bad_rows > 0","q|2,0|b|quarantine|","fe|2,1|doc|For each|concurrency 2","no|4,0|s|NO|","se|4,1|s|SE|","dk|4,2|s|DK|"],
e:["chk>if","if>q","if>fe","fe>no","fe>se","fe>dk"],
st:[{c:"The check task counts bad rows and saves the number as a task value.",on:"chk",s:{chk:"bad_rows = 0"}},{c:"If/else reads the value. Zero is not greater than zero.",on:"if",f:"chk>if"},{c:"The false branch runs and quarantine is excluded.",on:"if fe",off:"q",f:"if>fe",s:{q:"excluded"}},{c:"For each starts two countries at once, because concurrency is 2.",on:"fe no se",f:"fe>no fe>se",s:{no:"running",se:"running",dk:"waiting"}},{c:"When one finishes, the next item starts.",on:"no dk",f:"fe>dk",s:{no:"done",se:"done",dk:"running"},ok:"no se"},{c:"All items done, so the loop task succeeds.",on:"fe no se dk",s:{dk:"done"},ok:"fe no se dk"}]},

{s:1,id:"compute",t:"Pick compute for the workload",d:"jobs/run-serverless-jobs",m:"serverless|job cluster|all-purpose|high.memory|auto-optimization|performance_target|retr(y|ies)",
say:["Serverless starts quickly and needs no cluster settings. Its standard performance mode costs less and starts more slowly; performance-optimized mode is for urgent runs. Classic job compute still matters when you need specific instances, init scripts or libraries that serverless does not allow.","Serverless jobs may retry a failed task on their own. If running twice would do harm, such as sending invoices, turn off serverless auto-optimization for that task."],
pick:[["Nightly batch, can wait a few minutes","Serverless, standard mode"],["Notebook task runs out of memory","High-memory serverless setting"],["Must run at most once","Disable auto-optimization and set retries to 0"],["Scheduled job on an all-purpose cluster","Move it to serverless or job compute"]],
code:`tasks:
  - task_key: send_invoices
    max_retries: 0
    disable_auto_optimization: true
    environment_key: default
performance_target: STANDARD`,
trap:"max_retries: 0 alone is not enough on serverless. Auto-optimization can still retry the task.",
n:["t|0,1|who|Task|sends invoices","sv|2,1|eng|Serverless|auto-optimization on","r1|4,0|src|Run 1|","r2|4,2|src|Run 2|"],
e:["t>sv","sv>r1","sv>r2"],
st:[{c:"A task sends invoices. Its max_retries is set to 0.",on:"t"},{c:"The first run sends the invoices, then hits a network error.",on:"sv r1",f:"t>sv sv>r1",s:{r1:"sent, then failed"},bad:"r1"},{c:"Serverless auto-optimization retries anyway, so customers are billed twice.",on:"sv r2",f:"sv>r2",s:{r2:"sent again"},bad:"r2"},{c:"Set disable_auto_optimization to true for this task.",on:"sv",s:{sv:"auto-optimization off",r1:"failed",r2:"never starts"}},{c:"Now a failure stays a failure, and a person decides what to do.",on:"r1",off:"r2",ok:"sv"}]},

{s:1,id:"testing",t:"Test transformations",d:"notebooks/testing",m:"assertDataFrameEqual|assertSchemaEqual|unit test|integration test|pytest|DataFrame\\.transform",
say:["Write each transformation as a function that takes a DataFrame and returns a DataFrame. Chain them with `DataFrame.transform`. Then a unit test can feed in a few rows and compare the result, with no tables involved.","`assertDataFrameEqual` compares schema and data, ignores row order by default, and allows small differences in decimals. `assertSchemaEqual` checks only the structure. Integration tests run the whole pipeline in a test target."],
pick:[["Check logic quickly on every commit","Unit test with a few in-memory rows"],["Contract on columns and types only","assertSchemaEqual"],["Check expectations and table wiring","Integration test in a test catalog"],["Floating-point results","assertDataFrameEqual with rtol"]],
code:`def add_net(df, rate):
    return df.withColumn("net", F.col("gross") * (1 - rate))

def test_add_net(spark):
    df = spark.createDataFrame([(100.0,)], ["gross"])
    actual = df.transform(add_net, rate=0.2)
    expected = spark.createDataFrame(
        [(100.0, 80.0)], ["gross", "net"])
    assertDataFrameEqual(actual, expected, rtol=1e-5)`,
trap:"Comparing collect() lists depends on row order and exact decimals. It passes one day and fails the next.",
n:["in|0,0|src|Sample rows|gross 100.0","fn|2,0|eng|add_net()|the real function","out|4,0|s|Actual|","exp|4,2|doc|Expected|net 80.0","as|2,2|eng|assertDataFrameEqual|"],
e:["in>fn","fn>out","out>as","exp>as"],
st:[{c:"A unit test starts with a handful of rows made in memory.",on:"in"},{c:"They pass through the same function production uses.",on:"fn",f:"in>fn"},{c:"The result comes back in seconds, with no tables or clusters to prepare.",on:"out",f:"fn>out",s:{out:"net 80.000001"}},{c:"The assertion compares schema and values, ignoring row order.",on:"as exp out",f:"out>as exp>as"},{c:"The tiny decimal difference is within tolerance, so the test passes.",on:"as",ok:"as",s:{as:"passed"}}]},

{s:1,id:"stateful",t:"Watermarks, output modes and checkpoints",d:"structured-streaming/watermarks",m:"watermark|output ?mode|checkpoint|foreachBatch|state store|dropDuplicates",
say:["Streaming aggregations, joins and deduplication keep state in memory. A watermark tells Spark how late data may be, so it can close old windows and free that state. Without one, state grows for as long as the query runs.","The checkpoint stores source offsets and state. After a crash the query continues from there. Together with a Delta sink that gives exactly-once results. In `foreachBatch` you must make the write idempotent yourself, for example with MERGE."],
pick:[["Write each window once, when final","append mode with a watermark"],["Write only rows that changed","update mode"],["Rewrite the whole result each time","complete mode, small results only"],["Remove duplicates with bounded state","dropDuplicatesWithinWatermark"]],
code:`(events
  .withWatermark("event_time", "30 minutes")
  .groupBy(F.window("event_time", "10 minutes"), "device")
  .count()
  .writeStream
  .outputMode("append")
  .option("checkpointLocation", "/Volumes/main/chk/devices")
  .toTable("silver.device_counts"))`,
trap:"Each query needs its own checkpoint location. Sharing one, or deleting it to 'fix' an error, breaks the exactly-once guarantee.",
n:["ok|0,0|src|Event 12:01|","late|0,1|src|Event 12:05|20 min late","old|0,2|src|Event 11:40|too late","st|2,1|eng|State|windows open","ck|2,2|doc|Checkpoint|offsets and state","out|4,1|s|Delta table|"],
e:["ok>st","late>st","old>st","st>ck","st>out"],
st:[{c:"Events flow into 10-minute windows held in state.",on:"ok st",f:"ok>st",s:{st:"12:00 window: 1"}},{c:"A 20-minute-late event is inside the 30-minute allowance, so it still counts.",on:"late st",f:"late>st",s:{st:"12:00 window: 2"},ok:"late"},{c:"An event older than the watermark may be dropped. Its window is already closed.",on:"old",bad:"old",s:{old:"dropped"}},{c:"After every batch, offsets and state are saved to the checkpoint.",on:"st ck",f:"st>ck"},{c:"The driver crashes. On restart, state comes back from the checkpoint.",on:"ck st",s:{st:"restored: 2"},ok:"ck"},{c:"The watermark passes the window, so the final count is written once and the state is freed.",on:"st out",f:"st>out",s:{st:"window closed",out:"12:00 count = 2"},ok:"out"}]},

{s:2,id:"formats",t:"Ingest files and message buses",d:"connect/streaming/kafka",m:"Kafka|Kinesis|Pub/Sub|binaryFile|Parquet|startingOffsets|COPY INTO|multiplex",
say:["For files, Auto Loader reads JSON, CSV, Parquet, Avro, ORC, text, XML and binary files as they arrive. Delta and Iceberg are table formats, so read them as tables rather than as folders of files.","For message buses, use the `kafka`, `kinesis` or `pubsub` source. Kafka gives you `key` and `value` as binary, so cast and parse them. Keep the raw payload in bronze: if parsing was wrong, you can replay it."],
pick:[["Images or PDFs","Auto Loader with binaryFile"],["One topic carrying many event types","One multiplex bronze table, split in silver"],["Read the topic's history on first start","startingOffsets = earliest"],["Batches too large","maxOffsetsPerTrigger"]],
code:`raw = (spark.readStream.format("kafka")
  .option("kafka.bootstrap.servers", servers)
  .option("subscribe", "orders")
  .option("startingOffsets", "earliest")
  .load())

bronze = raw.selectExpr(
  "cast(key AS string) AS key",
  "parse_json(cast(value AS string)) AS payload",
  "topic", "partition", "offset", "timestamp")`,
trap:"startingOffsets counts only the first time. After that the checkpoint decides, so changing the option and restarting does nothing.",
n:["k|0,0|src|Kafka topic|key, value: binary","f|0,1|src|JSON, CSV files|","i|0,2|src|Images|","ss|2,0|eng|kafka source|","al|2,2|eng|Auto Loader|","br|4,1|b|Bronze|raw, replayable"],
e:["k>ss","f>al","i>al","ss>br","al>br"],
st:[{c:"Message buses and files need different readers.",on:"k f i"},{c:"The Kafka source hands you binary key and value columns.",on:"k ss",f:"k>ss"},{c:"Cast the value, then keep the payload with its topic, partition and offset.",on:"ss br",f:"ss>br",s:{br:"payload + offset"}},{c:"Auto Loader picks up new JSON and CSV files.",on:"f al",f:"f>al al>br"},{c:"With binaryFile, each image becomes a row with its path, size and bytes.",on:"i al br",f:"i>al al>br"},{c:"Bronze keeps everything raw, so a parsing bug can be fixed and replayed.",on:"br",ok:"br"}]},

{s:2,id:"cdc-targets",t:"Incremental CDC into Delta or Iceberg",d:"external-access/external-for-pipelines",m:"Iceberg|UniForm|CDC.*(target|pipeline)|change data",
say:["A CDC pipeline has three parts: a feed of changes, an ordered apply step, and a target table. In Lakeflow Pipelines the apply step is AUTO CDC, and only new change records are processed on each update.","Delta is the default target. When other engines need to read the result as Iceberg, you can publish Iceberg metadata for the same data files. Pipelines can also create managed Iceberg tables (Beta), but those do not accept AUTO CDC. The point is to avoid keeping two copies."],
pick:[["Consumers are on Databricks","Delta target"],["External engine reads an AUTO CDC target as Iceberg","Iceberg v3 properties on the Delta table"],["External engine must also write, no AUTO CDC","Managed Iceberg table (Beta)"],["Changes from a Delta source","Read its change data feed"]],
code:`CREATE OR REFRESH STREAMING TABLE customers;

CREATE FLOW customers_cdc AS AUTO CDC INTO customers
FROM stream(bronze_customer_changes)
KEYS (id)
APPLY AS DELETE WHEN op = 'DELETE'
SEQUENCE BY change_ts
COLUMNS * EXCEPT (op, change_ts)
STORED AS SCD TYPE 1;`,
trap:"Exporting a second copy in Iceberg format creates two tables to govern and keep in sync. Look for the option that shares the files.",
n:["ch|0,1|src|Change feed|insert, update, delete","fl|1,1|eng|AUTO CDC flow|new changes only","t|2,1|s|Customers|Delta files","dm|4,0|g|Databricks SQL|reads Delta","im|4,2|g|Other engine|reads Iceberg"],
e:["ch>fl","fl>t","t>dm","t>im"],
st:[{c:"The source emits a row for every insert, update and delete.",on:"ch"},{c:"Each pipeline update processes only the changes it has not seen.",on:"ch fl",f:"ch>fl"},{c:"The target ends up matching the source.",on:"fl t",f:"fl>t",ok:"t"},{c:"Databricks queries read it as Delta.",on:"t dm",f:"t>dm"},{c:"With Iceberg metadata published for the same files, another engine reads it too.",on:"t im",f:"t>im",ok:"im"}]},

{s:2,id:"connect",t:"Replicate databases with Lakeflow Connect",d:"ingestion/lakeflow-connect/cdc-overview",m:"Lakeflow Connect|gateway|SQL Server|MySQL|PostgreSQL.*(repl|connector|CDC)",
say:["Lakeflow Connect is the managed way to copy SQL Server, MySQL, PostgreSQL and Oracle into the lakehouse, including updates and deletes. You turn on change tracking at the source and configure a connector. There is almost no code.","In the gateway design, an ingestion gateway reads the database's change log continuously and stages the changes in a volume. A separate ingestion pipeline applies them to streaming tables on its own schedule."],
pick:[["Inserts, updates and deletes with little code","Lakeflow Connect"],["Query live data without copying it","Lakehouse Federation"],["Small table, daily refresh is fine","A simple scheduled load can be enough"],["Keep full row history","SCD type 2 on the table. On SQL Server, use CDC: change tracking misses changes between reads"]],
code:`-- each source has its own preparation
SQL Server   change tracking or CDC enabled
MySQL        binary log on, row format
PostgreSQL   logical replication, with a
             publication and a replication slot`,
trap:"Pausing the gateway to save money is risky. If the database deletes its change log first, you need a full refresh.",
n:["db|0,1|src|PostgreSQL|change log","gw|1,1|eng|Gateway|runs continuously","vol|2,1|doc|Staging volume|","ip|3,1|eng|Ingestion pipeline|hourly","t|4,1|b|Streaming tables|"],
e:["db>gw","gw>vol","vol>ip","ip>t"],
st:[{c:"The database records every change in its log, but keeps the log only for a while.",on:"db"},{c:"The gateway reads the log all the time and stages the changes.",on:"gw vol",f:"db>gw gw>vol"},{c:"The ingestion pipeline can run hourly, because the staged changes wait for it.",on:"vol ip t",f:"vol>ip ip>t",ok:"t"},{c:"Suppose someone stops the gateway overnight.",on:"gw",bad:"gw",s:{gw:"stopped"}},{c:"The database clears its old log. Those changes are gone.",on:"db",bad:"db",s:{db:"log cleared"}},{c:"The affected tables now need a full refresh, which costs more than the night saved.",on:"ip t",s:{t:"full refresh"},f:"vol>ip ip>t"}]},

{s:2,id:"sharing",t:"Share data: OpenSharing and Clean Rooms",d:"opensharing/create-share",m:"OpenSharing|Delta Sharing|clean room|recipient|\\bshare\\b",
say:["OpenSharing (formerly Delta Sharing) gives read access to live data without copying it. Between two Unity Catalog metastores you use Databricks-to-Databricks sharing: no tokens, and you can also share volumes, notebooks and models. For anyone else you use Databricks-to-Open, where the recipient authenticates with a credential.","Clean Rooms solve a different problem. Two parties want a joint result, but neither may see the other's rows. Only approved notebooks run, and only their output comes out."],
pick:[["Partner on Databricks with Unity Catalog","D2D, using their sharing identifier"],["Partner on Spark, pandas or Power BI","Databricks-to-Open"],["Overlap analysis without showing rows","Clean Room"],["Each partner sees only its own country","One share, filtered by recipient property"]],
code:`CREATE SHARE sales_share;
ALTER SHARE sales_share ADD TABLE main.gold.sales;

CREATE RECIPIENT partner
  USING ID 'aws:us-west-2:19a85dee-54bc-43a2';  -- D2D
GRANT SELECT ON SHARE sales_share TO RECIPIENT partner;`,
trap:"A share gives the recipient the rows. If the scenario says neither side may see the other's data, sharing is wrong and a Clean Room is right.",
n:["tb|0,0|g|Gold table|","sh|1,0|eng|Share|","dd|3,0|src|Databricks partner|sharing ID","op|4,1|src|Open client|credential file","a|0,2|src|Company A|","cr|2,2|eng|Clean Room|approved code only","b|4,2|src|Company B|"],
e:["tb>sh","sh>dd","sh>op","a>cr","b>cr"],
st:[{c:"A share is a named list of tables that recipients may read in place.",on:"tb sh",f:"tb>sh"},{c:"A partner on Databricks is recognized by metastore ID, so there is no token to manage.",on:"sh dd",f:"sh>dd",ok:"dd"},{c:"A partner on any other platform reads the same live data with a credential.",on:"sh op",f:"sh>op",ok:"op"},{c:"When neither company may see the other's rows, both contribute to a Clean Room.",on:"a b cr",f:"a>cr b>cr"},{c:"Only notebooks approved by the other side can run, and only results leave the room.",on:"cr",ok:"cr",s:{cr:"overlap = 48,210"}}]},

{s:2,id:"federation",t:"Query other systems with Lakehouse Federation",d:"query-federation/",m:"federat|foreign catalog|CREATE CONNECTION",
say:["Lakehouse Federation lets you query an external database through Unity Catalog without moving the data. A connection stores the host and credentials. A foreign catalog mirrors the external database, so its tables look like any others.","Permissions work as usual: users need `USE CATALOG`, `USE SCHEMA` and `SELECT` on the foreign catalog, and never see the credentials. Filters are pushed down to the source when possible."],
pick:[["Ad hoc report on live operational data","Federation"],["Heavy queries every few minutes","Ingest the data; do not load the source database"],["Tables in Glue or a Hive metastore, files in cloud storage","Catalog federation"]],
code:`CREATE CONNECTION pg TYPE postgresql OPTIONS (
  host 'db.example.com', port '5432',
  user secret('pg', 'user'),
  password secret('pg', 'password'));

CREATE FOREIGN CATALOG crm USING CONNECTION pg
  OPTIONS (database 'crm');
GRANT USE CATALOG, USE SCHEMA, SELECT
  ON CATALOG crm TO \`analysts\`;`,
trap:"Analysts need SELECT on the foreign catalog. Giving them USE CONNECTION instead hands out more than they need.",
n:["an|0,1|who|Analyst|SELECT on crm","uc|1,1|eng|Foreign catalog|crm","cn|3,0|doc|Connection|host, credentials","db|4,1|src|PostgreSQL|data stays here","dl|2,2|g|Lakehouse table|"],
e:["an>uc","uc>cn","cn>db","dl>uc"],
st:[{c:"An admin stores the host and credentials once, in a connection.",on:"cn db"},{c:"The foreign catalog shows the external tables in Unity Catalog.",on:"uc cn",f:"uc>cn"},{c:"The analyst queries it like any catalog and never sees a password.",on:"an uc",f:"an>uc",ok:"an"},{c:"The filter is pushed down, so the database returns only matching rows.",on:"uc cn db",f:"uc>cn cn>db",s:{db:"WHERE runs here"}},{c:"The same query can join the live rows with lakehouse tables.",on:"dl uc",f:"dl>uc",ok:"uc"}]},
];
