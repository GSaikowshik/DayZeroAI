# DayZero AI --- Project Blueprint

> **Purpose:** A practical product and engineering blueprint for
> evolving DayZero AI into an evidence-driven startup idea validation
> platform and a credible Cloud Data Engineering portfolio project.
>
> **Budget constraint:** ₹0. Use local tools and free public datasets.
> Do not depend on paid APIs or cloud services. Any service's free-tier
> limits and billing terms must be verified before use.
>
> **Status note:** This document describes the intended architecture and
> implementation plan. It does not claim that planned data pipelines,
> AWS resources, datasets, or features have already been implemented.

------------------------------------------------------------------------

## 1. Executive Summary

DayZero AI helps a founder investigate a startup idea by combining
public market evidence, transparent calculations, and AI-assisted
interpretation. A user enters an idea, chooses a target
geography---India first, with global comparisons later---and receives a
structured report.

The current application is built around **React + TypeScript, FastAPI,
Gemini, and Supabase/PostgreSQL**. The upgrade should preserve that
working product and add a repeatable data pipeline around it.

The project has two goals:

1.  **Product goal:** Give founders a useful, visually clear report that
    separates collected evidence from estimates and AI-generated
    explanations.
2.  **Portfolio goal:** Demonstrate data ingestion, schema validation,
    cleaning, deduplication, provenance, data-quality checks, file-based
    data lake design, SQL analytics, repeatable processing, and a
    cloud-ready architecture.

### Core principle

**Gemini must explain evidence, not invent evidence.** Calculations
should be performed by deterministic Python code. Any assumption or
estimate must be explicitly labelled, and every external fact should
carry its source and date when available.

------------------------------------------------------------------------

## 2. Problem Statement

A chat interface can produce a convincing startup report even when its
charts, market-share values, or revenue projections are not supported by
real evidence. That makes it difficult for a founder to distinguish
facts from plausible-sounding guesses.

DayZero AI should address this by:

-   Collecting relevant data from approved public sources or
    user-provided files.
-   Recording source URLs, retrieval timestamps, publication dates when
    available, and data-quality status.
-   Transforming source data into consistent, analysis-ready records.
-   Calculating metrics and revenue scenarios in code.
-   Asking Gemini to explain the evidence, assumptions, uncertainties,
    and risks.
-   Showing missing data and limitations rather than silently
    fabricating values.
-   Saving validation history so users can compare ideas and repeat
    analyses.

This is a decision-support tool, not a guarantee that a startup will
succeed or fail.

------------------------------------------------------------------------

## 3. Target Users and User Journey

### Initial target market

-   **Geography:** India first; global comparisons later.
-   **Primary users:** Aspiring founders, students, and early-stage
    entrepreneurs evaluating a business idea.
-   **Use case:** Investigate the market context, competition, possible
    revenue scenarios, risks, and next steps before investing
    substantial time or money.

### Proposed user journey

1.  User signs in and enters a startup idea.
2.  User selects a target geography, industry/category if known, and
    optional assumptions.
3.  FastAPI validates the request and checks whether suitable recent
    evidence is already cached.
4.  The pipeline fetches data from enabled, approved sources.
5.  Raw responses are stored before transformation.
6.  Python validates, normalizes, deduplicates, and quality-checks the
    data.
7.  Cleaned data is made available to SQL analytics.
8.  Python calculates deterministic metrics and scenario-based revenue
    estimates.
9.  Gemini receives a bounded evidence package and produces explanations
    grounded in that package.
10. The UI presents findings, sources, timestamps, assumptions,
    limitations, risks, and suggested validation actions.
11. The run and report metadata are saved so the user can revisit or
    compare ideas.

If a source is unavailable, the application should show partial results
and a warning rather than pretending that all sources succeeded.

------------------------------------------------------------------------

## 4. Product Scope

### Planned report sections

-   Market context and available market-size evidence
-   Market trends and relevant indicators
-   Competitor comparison and publicly available pricing, when lawful
    and available
-   Target customer hypotheses and customer pain points
-   Scenario-based revenue estimation
-   Business model suggestions
-   Risks, weaknesses, and unknowns
-   Transparent viability assessment
-   A practical action plan to validate the idea
-   Evidence sources, freshness, and quality indicators
-   Saved history and comparisons between startup ideas

### Important limitations

Not every source category will be available for every idea. Public
macroeconomic statistics cannot prove demand for a specific product.
News mentions are not direct measures of sales. Search-interest indices
are not absolute search volumes. Competitor information may be
incomplete or outdated.

The UI must distinguish:

-   **Observed evidence:** Directly retrieved from a source or supplied
    in a user file.
-   **Calculated metric:** Produced by documented code from stated
    inputs.
-   **Assumption:** Entered by the user or selected explicitly for a
    scenario.
-   **AI interpretation:** An explanation or hypothesis generated by
    Gemini.
-   **Unknown:** Information that the pipeline could not verify.

------------------------------------------------------------------------

## 5. Current Technology Foundation

The existing project is understood to use:

  -----------------------------------------------------------------------
  Component                           Existing / intended role
  ----------------------------------- -----------------------------------
  React + TypeScript                  User interface, idea input,
                                      dashboard, charts, history

  FastAPI                             Backend API and orchestration

  Gemini API                          Interpret evidence and draft
                                      explanations

  Supabase / PostgreSQL               Authentication and application
                                      records, subject to the existing
                                      schema and access policies

  GitHub                              Source control and project
                                      documentation
  -----------------------------------------------------------------------

The application reportedly runs locally with both frontend and backend.
The existing Supabase schema and row-level security policies must be
inspected before any schema changes. Do not assume table names or
columns until the audit is complete.

------------------------------------------------------------------------

## 6. Target Architecture

### Logical flow

``` text
React + TypeScript
        |
        v
FastAPI API / Orchestrator
        |
        +--> Validate request and permissions
        |
        +--> Cache lookup (source + query + geography + freshness)
        |
        v
Python ingestion adapters
        |
        +--> World Bank API
        +--> One verified India government dataset
        +--> Optional user-provided CSV
        |
        v
Raw data storage (local filesystem initially)
        |
        v
Validation and transformation
  - Schema/type checks
  - Normalization
  - Deduplication
  - Completeness and validity checks
  - Provenance and quality flags
        |
        v
Curated data (CSV / Parquet)
        |
        v
DuckDB SQL analytics
        |
        v
Deterministic metrics and revenue scenarios
        |
        +--> Evidence package --> Gemini grounded interpretation
        |
        v
FastAPI response --> React report/dashboard

Supabase/PostgreSQL:
  users, validation history, report metadata, scenario inputs,
  status, and references to source/evidence objects

Future optional AWS deployment:
  S3 raw + curated objects --> Glue Data Catalog --> Athena SQL
```

### Architecture stages

**Stage A --- Local-first MVP (required)**

-   Run the existing application locally.
-   Download source data using Python.
-   Preserve raw responses in local folders.
-   Transform data with Python, Pandas, and optionally PyArrow.
-   Store cleaned records as CSV or Parquet.
-   Query data with DuckDB.
-   Integrate the resulting metrics into FastAPI and the existing
    dashboard.
-   Keep Supabase only for existing application data and the additional
    metadata that is justified after schema inspection.

**Stage B --- Cloud-ready design (document and prepare)**

-   Use the same source adapters and transformation functions.
-   Define an S3 object layout for raw and curated data.
-   Document how Glue Catalog tables would describe curated files.
-   Document example Athena SQL queries.
-   Keep cloud-specific operations behind a storage/query interface
    where practical.

**Stage C --- AWS deployment (optional, only if genuinely zero-cost)**

-   Deploy only if the account has a verified no-cost path and billing
    risk is understood.
-   Never assume an AWS free tier guarantees a ₹0 bill.
-   Do not create resources that might incur charges.
-   If AWS access is not safely available, demonstrate the equivalent
    local pipeline and clearly document the planned AWS mapping.

------------------------------------------------------------------------

## 7. Data Sources and Recommended Datasets

Start with **two public data sources plus optional CSV upload**. Do not
attempt every possible source within ten days.

### 7.1 World Bank Indicators API --- recommended first source

-   Official documentation:
    <https://datahelpdesk.worldbank.org/knowledgebase/articles/889392>
-   Portal: <https://data.worldbank.org/>
-   Purpose: broad market context and country comparisons.
-   Potential indicators: population, GDP, GDP growth, internet use,
    mobile connectivity, and other indicators relevant to a chosen idea.
-   Engineering value: REST API ingestion, JSON parsing, time-series
    normalization, country/year keys, missing-value handling, and SQL
    aggregation.
-   Authentication: the documented Indicators API generally supports
    public access without an API key; verify current documentation
    before implementation.
-   Limitation: these are macro-level indicators, not proof of demand
    for an individual product.

Choose a small set of indicators relevant to the selected market.
Preserve indicator codes, country codes, years, units, and source
metadata.

### 7.2 India Open Government Data --- data.gov.in

-   Portal: <https://data.gov.in/>
-   API directory: <https://www.data.gov.in/apis>
-   Purpose: India-specific sector statistics.
-   Search potential datasets for MSMEs, education, telecom, employment,
    transport, or the sector relevant to the selected idea.
-   Engineering value: API/CSV ingestion, inconsistent schemas,
    source-specific normalization, data quality checks, and domain-level
    analytics.

**Required verification before coding:** choose one exact dataset and
confirm that it has useful fields, a working retrieval method, a
reasonable update schedule, and acceptable license/access terms. Do not
assume every portal dataset has a usable unauthenticated API.

### 7.3 User-provided CSV --- useful optional second ingestion mode

Potential content: - Competitor names and public pricing collected by
the user - Survey responses the user has permission to use - Customer
interview summaries - Market benchmarks with source notes

Validate column names, types, required fields, duplicates, missing
values, and units. Preserve the uploaded file and record its origin.
Avoid collecting personal information unnecessarily.

### 7.4 GDELT --- later phase

-   Project: <https://www.gdeltproject.org/data.html>
-   Purpose: narrow, time-bounded news coverage and event exploration.
-   Engineering value: incremental retrieval, timestamps, deduplication,
    text normalization, and trend aggregation.
-   Limitation: news volume is a proxy for coverage, not a direct
    measure of demand or revenue. It can also increase pipeline
    complexity. Add only after the first pipeline works and current
    access/usage terms have been checked.

### 7.5 Google Trends --- optional investigation

-   Help/documentation: <https://support.google.com/trends/>
-   Purpose: relative search interest over time and by geography.
-   Limitation: an index normalized to 0--100 is not absolute search
    volume. Available public datasets or interfaces do not necessarily
    offer unrestricted access to every query or geography. Verify the
    actual access method and terms before building an adapter.

### 7.6 Census and other government data --- optional

-   Census of India: <https://censusindia.gov.in/>
-   Potential use: demographic segmentation.
-   Limitation: published aggregate data may be old and is not a
    substitute for current estimates. Record the observation year and do
    not label old data as current.

### Source selection checklist

Before integrating a source, record:

1.  Official source name and URL
2.  Dataset/API name and identifier
3.  Access method and authentication requirements
4.  License and permitted use
5.  Expected schema and example response
6.  Geography, coverage, and observation period
7.  Publication/update frequency
8.  Rate limits and pagination
9.  Attribution requirements
10. Retrieval and failure behaviour

Prefer official APIs and downloadable datasets. Do not scrape sites
indiscriminately or bypass access controls.

------------------------------------------------------------------------

## 8. Local Data Lake and File Layout

Use a simple medallion-style organization. The initial version can use
the local filesystem.

``` text
data/
  raw/
    world_bank/
      indicator_observations/
        fetched_date=YYYY-MM-DD/
          response.json
          manifest.json
    india_open_data/
      dataset_name/
        fetched_date=YYYY-MM-DD/
          response.json
          manifest.json
    uploads/
      upload_id/
        original.csv
        manifest.json

  curated/
    market_indicators/
      country_year_indicators.parquet
    india_sector_statistics/
      sector_metrics.parquet

  analytics/
    market_context/
      market_context.csv
    quality/
      quality_report.json

  logs/
```

Example S3 mapping for a future deployment:

``` text
s3://<approved-bucket>/raw/world_bank/...
s3://<approved-bucket>/raw/india_open_data/...
s3://<approved-bucket>/curated/market_indicators/...
s3://<approved-bucket>/analytics/...
```

These are illustrative object-key patterns, not existing resources. Do
not create an S3 bucket until cost and access are verified.

### Bronze, silver, gold

-   **Bronze/raw:** preserve original payloads and manifests for
    reproducibility.
-   **Silver/curated:** cleaned, typed, standardized records with
    provenance.
-   **Gold/analytics:** aggregates and metrics prepared for the report.

Do not overwrite the only copy of raw data with transformed output.

------------------------------------------------------------------------

## 9. Evidence Record and Provenance

A normalized record should make it possible to answer: *Where did this
value come from, when was it retrieved, and what transformations were
applied?*

Example schema (illustrative, not collected data):

``` json
{
  "evidence_id": "example-id",
  "evidence_type": "market_indicator",
  "source": {
    "name": "World Bank Indicators API",
    "url": "https://data.worldbank.org/",
    "record_id": "INDICATOR_CODE",
    "published_at": null,
    "fetched_at": "2026-10-24T00:00:00Z"
  },
  "subject": {
    "country_code": "IND",
    "period": "2024"
  },
  "data": {
    "metric_name": "example_indicator",
    "value": 0,
    "unit": "source-defined"
  },
  "quality": {
    "status": "illustrative",
    "warnings": []
  },
  "pipeline_version": "0.1.0",
  "raw_object_key": "raw/example/response.json"
}
```

All values above are placeholders. Real records must use actual source
metadata and values.

Recommended fields: - Stable evidence ID - Source ID/name and source
URL - Source record/dataset identifier where available - `published_at`
when supplied by the source - `fetched_at` in UTC - Geography, period,
metric, value, unit, and currency if applicable - Quality status and
warnings - Raw object/file reference - Pipeline version and
transformation timestamp

Preserve conflicting observations from different sources with provenance
rather than silently merging them into one value.

------------------------------------------------------------------------

## 10. Data Quality and Reliability

The pipeline should create a quality report for every run.

### Checks

-   **Schema:** required columns exist and values have expected types.
-   **Completeness:** count missing required values.
-   **Validity:** years, units, country codes, and numeric values meet
    expected rules.
-   **Deduplication:** identify repeated records using a stable key
    appropriate to the dataset.
-   **Freshness:** compare observation/publication dates with the
    expected update cadence.
-   **Consistency:** detect inconsistent units or duplicate keys with
    conflicting values.
-   **Provenance:** verify every curated row can be traced to its
    source.
-   **Volume:** record input, output, rejected, and duplicate row
    counts.

### Example quality report

``` json
{
  "run_id": "example-run",
  "input_rows": 100,
  "output_rows": 96,
  "duplicate_rows": 2,
  "rejected_rows": 2,
  "missing_required_fields": 0,
  "status": "illustrative"
}
```

The counts are placeholders, not results from a real pipeline.

A source failure should not cause fake data to be emitted. Mark the
source unavailable, use eligible cached data only when its age is
visible, and show a warning in the report.

------------------------------------------------------------------------

## 11. Ingestion, Transformation, and Repeatability

### Pipeline steps

1.  Accept a validated idea, geography, and relevant filters.
2.  Resolve enabled data sources for the request.
3.  Check cache using source, query/filter parameters, geography, and
    freshness policy.
4.  Fetch data from an approved API or read a validated CSV.
5.  Store the raw payload before transformations.
6.  Write a manifest with source, fetch timestamp, query parameters,
    content hash where useful, and pipeline version.
7.  Validate the response schema.
8.  Normalize field names, types, country codes, dates, units, and
    missing values.
9.  Deduplicate using a documented natural key.
10. Produce a quality report and a curated file.
11. Run SQL queries and deterministic calculations.
12. Build a bounded evidence package for Gemini.
13. Save report metadata and return results to the frontend.

### Idempotency

Running the same input twice should not create duplicate curated
records. Use stable natural keys, content hashes where appropriate,
deterministic output locations, and run metadata. Avoid appending
duplicates without checks.

### Caching

Cache by source and relevant request parameters. Use source-specific
TTLs based on actual update frequency. Display retrieval timestamps and
distinguish fresh data from stale cache. Do not assume all sources
should have the same TTL.

### Suggested local Python packages

-   `requests` or `httpx` --- HTTP access
-   `pandas` --- tabular transformations
-   `pyarrow` --- Parquet support, if needed
-   `duckdb` --- local SQL analytics
-   `pydantic` --- request and record validation
-   Python standard `logging` --- structured logs

Keep dependencies small. Add a package only when a specific pipeline
requirement needs it.

------------------------------------------------------------------------

## 12. SQL Analytics with DuckDB

DuckDB provides a free, local SQL engine for querying CSV and Parquet
files. It is a practical stand-in for developing analytical queries
before any optional Athena deployment.

Potential analytics: - Latest available indicator by country and
metric - Country-to-country comparisons - Year-over-year changes where
the data supports them - Sector statistics by period and geography -
Data completeness and freshness by source - Evidence counts by category
and quality status

Example query against a curated Parquet file (adjust the path and column
names to match the actual dataset):

``` sql
SELECT
    country_code,
    metric_name,
    period,
    value
FROM read_parquet('data/curated/market_indicators/*.parquet')
WHERE country_code IN ('IND', 'USA')
ORDER BY metric_name, period DESC;
```

Do not use this example until the curated file and column names exist.
The final queries should be tested against the chosen source schema.

------------------------------------------------------------------------

## 13. Revenue Estimation and Market Sizing

### Revenue scenarios

Revenue should be calculated in Python, not invented by Gemini.

For a simple subscription scenario:

`monthly_gross_revenue = paying_customers × monthly_price`

For example, **if** a user assumes 500 paying customers and a price of
₹299 per month, illustrative gross monthly revenue is ₹149,500. This is
a mathematical scenario, not evidence that 500 customers will be
acquired.

Provide low, base, and high scenarios with explicit inputs: - Reachable
target customers - Assumed conversion rate - Paying customer count -
Price - Time period - Churn/retention assumptions where applicable -
Exclusions such as taxes, refunds, and operating costs

Keep calculated values, source-derived values, and user assumptions in
separate fields. Display the assumptions alongside the result.

### Market sizing

Where reliable inputs exist, distinguish: - **Top-down context:**
published market estimates with source, geography, definition, and
year. - **Bottom-up estimate:** reachable customer count × plausible
spend, with each assumption stated. - **Unavailable:** when evidence is
insufficient to calculate responsibly.

Do not invent TAM/SAM/SOM values or cite a broad global industry number
as if it precisely describes the user's target segment.

### Viability score

Define a transparent rubric before assigning a score. Potential
dimensions: - Evidence coverage and freshness - Market context -
Competitive intensity - Business-model clarity - Feasibility and
execution risks - Strength of customer-demand evidence

Show the dimension scores, their definitions, and the evidence gaps. A
score should express the limits of available evidence---not guarantee
success.

------------------------------------------------------------------------

## 14. Grounded Gemini Integration

Gemini should receive structured evidence and calculations rather than
an unrestricted instruction to invent a report.

### Suggested workflow

1.  Python produces a compact evidence package with sources, timestamps,
    units, quality warnings, and calculated metrics.
2.  The API asks Gemini to summarize what the evidence suggests.
3.  The prompt explicitly says not to invent statistics, citations,
    competitors, prices, or sources.
4.  The response separates observations, assumptions, hypotheses, and
    recommendations.
5.  The backend validates the response shape and verifies that cited
    evidence IDs exist in the supplied evidence package.
6.  The UI shows sources next to the claims they support.

### Fallback behaviour

If Gemini is unavailable or the free quota is exhausted: - Keep
ingestion, transformations, SQL, and deterministic metrics functional. -
Return a structured report containing available metrics, sources, and
limitations. - Optionally show a clear message that AI interpretation is
temporarily unavailable.

Do not make the entire data pipeline dependent on the Gemini API.

------------------------------------------------------------------------

## 15. Supabase and Application Data

Supabase remains the application database. The existing schema must be
audited before proposing migrations.

### First inspect

-   Public table names, columns, data types, defaults, and nullability
-   Existing authentication and ownership relationships
-   Row-level security (RLS) enabled status
-   RLS policies and grants
-   How validation history and reports are currently saved
-   Whether backend endpoints enforce ownership checks

Use read-only schema queries before changing anything. Do not paste
database passwords, service-role keys, access tokens, or other secrets
into chat or commit them to GitHub.

### Possible future entities

Only add or modify tables after comparing them with the real schema.

-   **Validation runs:** user, idea, target region, status, timestamps,
    pipeline version
-   **Evidence sources:** source name, type, access method, license
    notes, enabled status
-   **Evidence records:** run ID, source, evidence type, source
    URL/record ID, timestamps, quality status, object key
-   **Revenue scenarios:** scenario type, customer count, price, period,
    result, assumptions
-   **Validation reports:** report JSON, metrics, risks,
    recommendations, creation time

Full raw payloads should generally live in files/S3 rather than bloating
application tables. Store references and compact metadata in PostgreSQL
where appropriate.

### Security

-   Check that a user can only read or modify their own records.
-   Review RLS policies and backend authorization together.
-   Do not trust a user ID supplied by the client without verifying
    identity.
-   Keep privileged secrets on the server, never in frontend bundles.
-   Validate uploads and restrict file size/type.
-   Do not store unnecessary personal or sensitive data in research
    datasets.

------------------------------------------------------------------------

## 16. Strict ₹0 Budget Strategy

The project must be usable without requiring paid services.

  -----------------------------------------------------------------------
  Need                    Free/local choice       Constraint
  ----------------------- ----------------------- -----------------------
  Public market           World Bank API          Verify current access
  indicators                                      and terms

  Indian sector data      Selected data.gov.in    Verify dataset-specific
                          dataset                 API, schema, and
                                                  license

  Transformations         Python + Pandas         Runs locally

  Columnar storage        Parquet via PyArrow     Runs locally

  SQL analytics           DuckDB                  Runs locally

  Raw/curated storage     Local filesystem        Uses disk space

  App database            Existing Supabase free  Monitor quota and plan
                          allowance, if available limits

  Source control          Existing GitHub         Never commit secrets or
                          repository              large sensitive files

  AI explanations         Existing Gemini         Check billing and
                          integration only if     quotas; no assumption
                          current quota permits   of unlimited free use

  Cloud services          Optional, only after    No AWS resources that
                          cost verification       could create a bill
  -----------------------------------------------------------------------

### Budget rules

1.  No paid APIs or subscriptions.
2.  No dependency on an AWS account or free tier for the core MVP.
3.  Do not assume a free-tier label guarantees zero cost.
4.  Keep AI calls small and optional.
5.  Use a local cache to avoid unnecessary repeated requests.
6.  Do not deploy publicly until secrets, authentication, access
    control, and costs have been checked.
7.  Do not enter payment details or enable paid resources just to
    complete the portfolio project.

------------------------------------------------------------------------

## 17. Ten-Day Implementation Plan

### Days 1--2: Audit and design

-   Inspect the repository structure and current API routes.
-   Run the application locally and record the current working
    behaviour.
-   Audit Supabase tables, columns, RLS, and policies.
-   Select the first World Bank indicators and one India-specific
    dataset.
-   Verify source access, schema, terms, and sample responses.
-   Agree on the evidence record and pipeline manifest.

**Deliverable:** source-selection note, schema audit, architecture
diagram, and implementation checklist.

### Days 3--4: First ingestion adapter

-   Create a small Python ingestion module.
-   Fetch a limited World Bank dataset.
-   Save raw JSON and a manifest locally.
-   Add timeouts, error handling, pagination where needed, and logging.
-   Add schema checks and a repeatable command to run ingestion.

**Deliverable:** a repeatable ingestion run that preserves the source
response.

### Days 5--6: Transformation and quality

-   Normalize fields, dates, country codes, units, and missing values.
-   Add deterministic deduplication.
-   Write curated CSV or Parquet files.
-   Generate a quality report.
-   Add tests for malformed input, duplicates, missing values, and
    source failure.
-   Verify that repeated runs do not duplicate curated records.

**Deliverable:** raw-to-curated pipeline with quality checks and tests.

### Days 7--8: Analytics and product integration

-   Query curated data with DuckDB.
-   Implement transparent market-context metrics.
-   Implement low/base/high revenue scenarios from explicit assumptions.
-   Connect the results to FastAPI.
-   Ground Gemini explanations in the evidence package.
-   Display citations, observation dates, freshness, assumptions, and
    warnings in React.

**Deliverable:** one complete startup validation flow with traceable
evidence.

### Days 9--10: Reliability and portfolio readiness

-   Add the selected government dataset if its access is verified and
    time permits.
-   Test source errors, empty data, stale cache, and AI quota
    exhaustion.
-   Check access control and report ownership.
-   Document local setup, environment variables, pipeline flow, data
    dictionary, and known limitations.
-   Add screenshots or a short demo recording if possible.
-   Document the future S3 → Glue Catalog → Athena design without
    claiming unbuilt cloud deployment.

**Deliverable:** a demonstrable local end-to-end project and a clear
README.

------------------------------------------------------------------------

## 18. Testing and Acceptance Criteria

The MVP is ready when the following are true:

-   [ ] Existing frontend and backend still run.
-   [ ] At least one approved public source can be retrieved.
-   [ ] Original responses are preserved with timestamps and source
    metadata.
-   [ ] Schema and data-quality checks run consistently.
-   [ ] Duplicate input does not create duplicate curated records.
-   [ ] Curated data can be queried using DuckDB SQL.
-   [ ] Revenue scenarios are calculated deterministically from explicit
    assumptions.
-   [ ] Gemini is instructed to use supplied evidence and not invent
    statistics.
-   [ ] Every source-backed claim can be traced to evidence or is
    clearly labelled as a hypothesis.
-   [ ] A source or Gemini failure produces a transparent fallback
    rather than fake results.
-   [ ] Existing report/history behaviour remains intact.
-   [ ] User-owned records are protected by appropriate authorization
    and RLS policies.
-   [ ] No secrets are committed to GitHub.
-   [ ] The core project works without a paid cloud dependency.

------------------------------------------------------------------------

## 19. Risks and Mitigations

  -----------------------------------------------------------------------
  Risk                                Mitigation
  ----------------------------------- -----------------------------------
  A dataset has no usable API         Verify it before coding; use an
                                      official downloadable CSV or choose
                                      another source

  Data is old or sparse               Display observation dates,
                                      coverage, and warnings

  AI fabricates market statistics     Calculate metrics in code; ground
                                      explanations in structured evidence

  Free API quota runs out             Cache responsibly and keep the
                                      deterministic report functional

  Duplicate data on reruns            Use stable keys, manifests, and
                                      idempotent transformations

  Source terms prohibit intended use  Read and document terms before
                                      integration

  Cloud charges                       Keep the core local; use cloud only
                                      after explicit cost verification

  Existing schema conflicts with the  Audit first and reuse existing
  proposed model                      structures where possible

  Cross-user data exposure            Verify ownership checks, RLS
                                      policies, and backend authorization

  Scope becomes too large             Deliver one robust pipeline before
                                      adding more sources or technologies
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 20. Portfolio and Interview Talking Points

Once implemented and tested, the project can demonstrate:

-   REST API ingestion
-   Batch data processing
-   Raw and curated data organization
-   Schema enforcement and data validation
-   Deduplication and idempotency
-   Data lineage and provenance
-   Data-quality reporting
-   Python/Pandas transformation
-   Parquet columnar storage
-   SQL analytics with DuckDB
-   Transparent business metrics
-   API integration and graceful failure handling
-   AI grounded in structured evidence
-   Cloud-ready object storage and analytics design
-   Data privacy and access-control awareness

**Describe only what has actually been built.** If AWS Glue and Athena
are documented but not deployed, say that the local pipeline is designed
to map to those services rather than claiming hands-on deployment
experience.

### Suggested resume bullet after implementation

> Built an evidence-driven startup validation platform using Python,
> FastAPI, public data APIs, Pandas, Parquet, DuckDB, and Supabase;
> implemented repeatable ingestion, schema validation, deduplication,
> provenance tracking, data-quality reports, and transparent revenue
> scenarios, with a cloud-ready design for S3, Glue, and Athena.

Edit this bullet to match the actual completed features and measured
results.

------------------------------------------------------------------------

## 21. Learning Resources

### Data sources

-   World Bank Indicators API:
    <https://datahelpdesk.worldbank.org/knowledgebase/articles/889392>
-   World Bank Data: <https://data.worldbank.org/>
-   India Open Government Data: <https://data.gov.in/>
-   India Open Data APIs: <https://www.data.gov.in/apis>
-   GDELT Project: <https://www.gdeltproject.org/data.html>
-   Google Trends Help: <https://support.google.com/trends/>

### Data engineering tools

-   Pandas: <https://pandas.pydata.org/docs/>
-   PyArrow: <https://arrow.apache.org/docs/python/>
-   DuckDB: <https://duckdb.org/docs/>
-   FastAPI: <https://fastapi.tiangolo.com/>
-   Pydantic: <https://docs.pydantic.dev/>
-   Supabase: <https://supabase.com/docs>
-   GitHub: <https://docs.github.com/>

### AWS --- future architecture reference

-   Amazon S3:
    <https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html>
-   AWS Glue: <https://docs.aws.amazon.com/glue/latest/dg/>
-   Athena with Glue Data Catalog:
    <https://docs.aws.amazon.com/athena/latest/ug/data-sources-glue.html>

Always check current product documentation, dataset licenses, service
limits, and billing terms before use.

------------------------------------------------------------------------

## 22. Immediate Next Steps

1.  Run the read-only Supabase schema audit and inspect RLS policies.
2.  Review the existing repository structure and API behaviour.
3.  Select a small set of World Bank indicators relevant to a sample
    startup idea.
4.  Retrieve a real API response and inspect its fields.
5.  Verify one candidate India-specific dataset before integrating it.
6.  Implement the first raw-data ingestion script locally.
7.  Add transformations and quality checks before changing the product
    schema.

**First milestone:** one real source, one repeatable pipeline, one
curated dataset, one SQL analysis, and one report that transparently
shows evidence and assumptions---all within the ₹0 budget.

------------------------------------------------------------------------

*Document status: planning blueprint. Dataset access, existing database
schema, source permissions, and implementation status must be verified
during development.*
