# IPStephGPT product plan

**LOLgotchaLOL** starts with patent claims and finds products, releases, and implementations worth investigating. **Vanguard** starts with emerging technical problems and develops invention opportunities worth evaluating for filing. **HighGround** is a separate app.

IPStephGPT should answer two questions from a single workspace. What is already happening in the market that our patent team should investigate? What technical problem could we solve and document ahead of the market?

## 1. LOLgotchaLOL

LOLgotchaLOL supports patent owners and their teams investigating potential infringement, analysts mapping third-party portfolios, and product teams evaluating freedom to operate before a release.

| Capability | What the analyst can do |
| --- | --- |
| Patent-first search | Enter a patent number, upload a portfolio, select claims or enter a technical limitation. Find product documents, release notes, repository code and other public evidence against each limitation. |
| Product-first search | Enter a product, company, repository or feature. Resolve ownership, subsidiaries, versions, launch dates and markets. Find potentially relevant active grants and pending families for review. |
| Portfolio radar | Follow patent families, continuations, related applications, assignees and technical classifications. Surface grants, status changes, expiration events and assignments with links to the official record. |
| Claim chart | Inspect one numbered claim at a time. Expand inherited limitations for dependent claims. Record the source, exact quote or file section, version, date and reasoning for each limitation. Mark it supported, contradicted, ambiguous or missing. |
| Historical investigation | Reconstruct when a feature first appeared and how it evolved. Preserve commit SHA and file path, release tags, archive dates, documentation version and region where available. Compare that timeline with priority, publication, grant and applicable legal events. |
| Technical and legal review | Record open claim-construction questions, actors and sequence for method claims, implementation details that need testing, ownership or authority to act, applicable territory and current status. Attach prosecution history or related prior art for counsel review. |
| Freedom to operate and design-around | Map active claims to the team's exact design, planned markets and release date. Compare alternate implementations by the limitations they change, engineering tradeoffs and residual questions for counsel. |
| Case intake | Assign an owner, collect supporting and conflicting evidence, record reviewer decisions, and export a claim chart and timeline. Route substantial leads to counsel for decisions on investigation, licensing or enforcement. |

Rank leads using independently inspectable fields for claim limitation coverage, quality of evidence, product version and territory, status freshness, and unresolved questions. Each candidate stays tied to a specific claim and product version. A material missing limitation stays visible in any export and in the candidate's review state.

**Initial workflow.** Import a patent → choose a grant, claim and jurisdiction → run a targeted scan → map evidence and gaps → dismiss, monitor, investigate or send a review packet to counsel.

## 2. Vanguard

Vanguard tracks technical change, finds underserved problems, identifies differentiating mechanisms and helps inventors produce a disclosure for attorney review.

| Capability | What the inventor can do |
| --- | --- |
| Sector radar | Follow technical topics, CPC and IPC classes, companies, research groups, open-source ecosystems and hardware components. Compare new launches, rising repository activity, papers, standards proposals, public grants and procurement notices. |
| Problem mining | Cluster recurring technical constraints from issues, documentation, reviews, papers and supplier material. Link each proposed problem to its underlying evidence and preserve its date. |
| Whitespace map | Compare use cases, technical approaches, operating constraints, industry segments and prior-art density. Show the searched terms, classifications, jurisdictions, dates and gaps in coverage behind every view. |
| Cross-industry discovery | Identify mechanisms that may transfer between sectors. Use new hardware capabilities, protocol standards, cost curves or changes in operating conditions to propose specific technical hypotheses. |
| Invention workbench | Record the exact problem, baseline, proposed mechanism and why it could work. Compare embodiments, fallback designs, components, tradeoffs and expected technical effects. Attach diagrams, prototypes, experiments and results. |
| Prior-art review | Search patent and non-patent literature using synonyms, classes, citations and translations. Maintain the closest references and compare material technical features side by side. Track published dates, contradictory evidence and unanswered questions. |
| Opportunity prioritization | Show problem frequency, timing, market fit, feasibility, strength of differentiation and breadth of the search. Preserve explanations, sparse evidence and low confidence. Let reviewers advance, park or dismiss a lead with a reason. |
| Invention disclosure and filing brief | Collect inventor contributions, conception and disclosure history, problem and mechanism, variants, drawings, experimental support and closest art. Export a review packet and track drafting, filing decisions, priority references and counsel-confirmed dates. |
| Post-filing watch | Start a LOLgotchaLOL watch from a tracked application or grant, record status events, and monitor new documents and competitive activity relevant to particular claims. |

A sector scan starts with a field and identifies recurring constraints. An invention scan starts with a proposed mechanism and tests it against prior art. Keep the disclosure private and send only the specific query terms chosen for external research.

**Initial workflow.** Follow a technology → cluster recurring technical problems → formulate a candidate mechanism → compare closest references → plan validation → export an invention disclosure for counsel.

### How the two sides work together

In an AI infrastructure pilot, LOLgotchaLOL could map a claim involving latency budgets and accelerator queue depth to a particular inference router release. It would keep the trigger for re-routing open if the public documentation fails to establish it. The same sector watch could feed Vanguard an emerging need for predictable inference on intermittent connections. Vanguard would compare a proposed scheduling mechanism with edge dispatch patents and papers, then ask the inventor to document the different operating constraint, implementation and tests. Each investigation keeps its own conclusion and source trail.

## 3. Intelligence sources

Each source carries its region, supported fields, indexing or query limits, update schedule and access mode. A scan report distinguishes a source that returned zero records, an unavailable source, a capped query and a source that requires manual review.

| Source family | Launch coverage | Expansion |
| --- | --- | --- |
| Patent publications and claims | Public patent discovery and exact publication lookup. Link to official records for verification. | USPTO Open Data Portal and Patent Center, assignment and maintenance records, EPO Register and OPS, WIPO PATENTSCOPE, and other jurisdictions by demand. Normalize families and legal events. |
| GitHub | Public repository search and README evidence. | Permitted code search, issues, pull requests, releases, tags, commit-pinned links and authorized private repositories. |
| Product Hunt and G2 | Relevant public discovery links. Use supported APIs or licensed feeds where available. | Product launches, category maps, changelog comparisons and permitted review metadata. |
| Research and standards | arXiv preprints. | OpenAlex, Crossref, standards drafts, conference proceedings, university technology transfer disclosures and citations. |
| Hardware and industry | Capture public datasheets, product manuals and certification material as evidence. | Supplier catalogs, regulatory databases, public procurement, grant awards and other sector-specific feeds. |
| The open web | Product documentation, blogs, changelogs and other permitted public pages. | Historical snapshots, specialized indexes, curated industry sources and permitted licensed archives. |
| REA | Configurable source slot. | Confirm the intended REA service or dataset and its access method before integration. |

A single scan uses explicit source selections and budgets. It generates narrower lexical and semantic queries, expands technical terms and patent classes, deduplicates patent families and product matches, and keeps a search ledger. Use source-native APIs and permitted feeds before indexed results or manual evidence intake. Preserve provenance and observe the terms and retention rules of each source.

## 4. Workspace and platform

- **Command center.** Show cases requiring attention, strongest new signals, source health and upcoming decisions. Make LOLgotchaLOL and Vanguard distinct primary destinations with a shared search and Evidence Vault.
- **Four scan entry points.** Start from a patent, a product or company, a technology sector, or a proposed invention. Every run records its purpose, exact queries, source responses, search coverage and errors. Let analysts rerun an investigation and compare what changed.
- **Evidence Vault.** Store canonical URL, source ID, cited excerpt, retrieval time, publication or release time, product and version, jurisdiction and reviewer annotations. Keep permitted snapshots or hashes, stable file anchors, negative findings and superseded records. Attach evidence to multiple cases without creating conflicting copies.
- **Portfolio and case graph.** Link organizations, products, capabilities, versions, repositories, patents, families, claims, evidence, signals and invention briefs. Track relationships with source references and dates. Support manual corrections to company and family resolution.
- **Watchlists and alerting.** Schedule queries and monitor product releases, repository changes, research trends and patent events. Deduplicate alerts, compare against known results and offer digest or high-priority delivery. Keep retries and per-source quota controls visible in scan history.
- **Reasoning and validation.** Use search to retrieve candidates, structured checks to validate patent numbers and dates, and models to propose mappings and query expansions with citations. Preserve claim text, excerpts, report versions and human decisions. Ask reviewers to resolve conflicts before a case advances.
- **Review and collaboration.** Assign owners, tag, comment, compare versions, record decisions and set case permissions. Use analyst, inventor, counsel and administrator roles. Export claim charts, timelines, search logs, evidence inventories and filing briefs in formats counsel can work with.
- **Private workspaces.** Isolate organizations and sensitive matters. Encrypt data, restrict connector credentials to the server, govern document access and retention, and audit exports and search activity. Keep unpublished invention text and private files within the authorized workspace, with deliberate controls over what goes into external queries.
- **Service architecture.** Use a job queue for provider-dependent scans, a relational store for investigations and decisions, a full-text and semantic index for retrieval, and access-controlled object storage for evidence artifacts. Process connectors independently so a provider timeout preserves completed work. Track latency, quotas, failures, coverage, freshness and model usage by scan.
- **Counsel handoff.** Produce reviewable material for infringement, FTO, design-around, licensing and patentability decisions. Track authority to act, counsel review and recorded filing details. Enforcement communications and filing submissions remain separately authorized steps.

## 5. Build order and release gates

| Phase | Scope | Exit gate |
| --- | --- | --- |
| 0 · Source and quality baseline | Select pilot sectors, jurisdictions and source access. Build a reviewed seed set with published patents, real product artifacts, known overlap examples, near misses and technical whitespace examples. | Reviewers agree on the evidence fields, candidate states and priority cases. Each launch connector has a documented access method and coverage limit. |
| 1 · Analyst workbench | Manual scans, GitHub, public patent discovery and exact lookup, arXiv, source coverage, scan history, evidence vault, LOLgotchaLOL claim chart, Vanguard opportunity review and filing brief export. | A reviewer can trace each populated chart entry to an exact source and reproduce the search. An inventor can export a complete disclosure with closest references and open questions. A failed provider leaves its outcome visible and preserves other results. |
| 2 · Monitoring and historical research | Scheduled watchlists, release and claim-version history, official US status checks, portfolio imports, source expansion, evidence snapshots, code permalinks, alerting and case assignment. | A repeated scan explains meaningful changes. Reviewers can reconstruct a historical product version and verify which patent record and claim version applied at the time. |
| 3 · Portfolio and counsel workflows | FTO and design-around review, multi-jurisdiction coverage, structured invention intake, collaboration, private connectors, audit and retention controls, filing and status tracking. | Policy and access tests pass across organizations and matters. Counsel can inspect the packet, correct assumptions and record a decision with a durable audit trail. |

**Recommended pilot scope.** Start with US claim screening, with international publications searchable for research. Use AI infrastructure or developer tooling for the software pilot and battery management for the hardware pilot. Each gives the product a concrete subject area to test. Keep the source and patent data models open to more sectors.

**Measure usefulness.** Track how often reviewers find a relevant candidate near the top, accept a particular evidence mapping, or identify a missing limitation. Measure time to complete a claim chart, time to produce a review-ready invention disclosure, false alerts, source freshness and cases where underlying records are inaccessible. Include difficult cases where similar vocabulary describes a different mechanism or where a later release is the only supporting evidence.

## 6. Decisions to settle before expanding coverage

1. Which patents, portfolios and technical sectors should the first scan use?
2. What does REA refer to, and is there a public or licensed way to access it?
3. Who reviews claim charts, invention disclosures and launch decisions?
4. Which jurisdictions and launch markets matter after the US pilot?
5. What evidence can be retained under each provider agreement, and who can access private invention material?
