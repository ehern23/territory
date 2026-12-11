import type { SellerPreset } from "@/domain/profile";
import { intel, opp, person, signal, unit } from "../dsl";

/**
 * Databricks territory: enterprises bringing data engineering, analytics and
 * AI onto one lakehouse. Target companies are real; theses are seller
 * inference; people, stages and dollars are demo. Nothing here describes an
 * actual customer relationship.
 */
export const databricks: SellerPreset = {
  aliases: ["databricks", "databricks inc", "data bricks"],
  profile: {
    id: "databricks",
    company: "Databricks",
    productName: "Databricks",
    product: "The Data Intelligence Platform: lakehouse, data engineering, SQL analytics, governance and AI on one open foundation",
    category: "data and AI platform",
    role: "AE",
    territoryLabel: "Databricks Enterprise",
    motion: "lakehouse consolidation",
    icp: "Large enterprises with fragmented lakes, warehouses and machine-learning tools that want one governed, open platform for data engineering, analytics and AI.",
    valueProps: [
      "One lakehouse for data engineering, SQL analytics and AI",
      "Unified governance and lineage with Unity Catalog",
      "Open formats: Delta Lake and Apache Iceberg",
      "Build and evaluate AI agents on your own governed data",
    ],
    personas: ["Chief Data & AI Officer", "VP Data Platform", "Head of Machine Learning", "Director, Data Engineering", "CIO"],
    archetype: "data-infra",
    source: "preset",
  },
  seeds: [
    {
      id: "jnj",
      name: "Johnson & Johnson",
      sector: "Health care products",
      tier: 1,
      potentialArr: 8_500_000,
      motion: "lakehouse consolidation",
      lastActivityDaysAgo: 2,
      lastActivity: "Lakehouse architecture review with Enterprise Data & AI",
      thesis:
        "Pharmaceutical research and medical devices produce clinical, real-world and manufacturing data that rarely sits in one place. Consolidating pipelines is the opening; governed AI for research is the expansion. Seller hypothesis, not a confirmed opportunity. Corporate Functions is held dormant.",
      units: [
        unit("data", "Enterprise Data & AI", "data-ai", "Central data platform and machine-learning engineering. The live evaluation sits here.", { size: 1.4, short: "Data & AI" }),
        unit("pharma", "Innovative Medicine R&D", "data-ai", "Clinical, genomic and real-world evidence data for research teams.", { short: "Medicine R&D" }),
        unit("medtech", "MedTech Digital", "product-engineering", "Connected devices and surgical data products.", { short: "MedTech" }),
        unit("corp", "Corporate Functions", "finance", "Finance and HR reporting. No initiative in scope for this demo.", { dormant: true, short: "Corporate" }),
      ],
      stakeholders: [
        person("vp-platform", "VP, Data Platform", "Technical Buyer", 4, "data", "meeting", "Meeting booked to size the first migration wave."),
        person("dir-de", "Director, Data Engineering", "Champion", 4, "data", "engaged", "Champion: wants to retire duplicate pipelines between lake and warehouse."),
        person("cdao", "Chief Data & AI Officer", "Executive Sponsor", 5, "data", "unworked", "Sponsor for any enterprise platform decision. Unworked."),
        person("gov", "Head of Data Governance & Privacy", "Security", 3, "data", "engaged", "Needs lineage and access control across every study."),
        person("rwe", "Director, Real-World Evidence", "Technical Buyer", 4, "pharma", "researched", "Analysts wait weeks for curated study datasets."),
        person("medtech-eng", "Head of Device Data Engineering", "Influencer", 4, "medtech", "unworked", "Streams device telemetry into a separate stack."),
      ],
      opportunities: [
        opp("pipelines", "Pipeline consolidation on the lakehouse", "data", 2_600_000, "Qualified", ["vp-platform", "dir-de"], "Agree success criteria for a three-pipeline migration pilot.", "dir-de"),
        opp("research-ai", "Governed AI for research data", "pharma", 4_800_000, "Forming", ["cdao", "gov", "rwe", "medtech-eng"], "Executive working session on governed study data for AI.", "gov"),
      ],
      signals: [
        signal("Data platform consolidation program", "Demo: a program to reduce overlapping data platforms is under way.", "platform-migration", "strong", "data"),
        signal("AI governance council", "Demo: a council now reviews every model that touches study data.", "governance", "moderate", "pharma"),
      ],
      intelligence: [
        intel("Company Scale", "Medicines and medical technology", "Johnson & Johnson operates two large businesses, Innovative Medicine and MedTech, each with its own research and data estates."),
        intel("AI Adoption", "Data science in R&D", "The company has spoken publicly about applying data science across drug discovery and development. Seller inference: access to curated, governed data is the limiting step."),
        intel("Security / Governance", "Patient and study data", "Clinical and real-world data carry strict privacy and validation rules. Seller inference: lineage and fine-grained access decide the platform choice."),
      ],
    },
    {
      id: "bofa",
      name: "Bank of America",
      sector: "Banking",
      tier: 1,
      potentialArr: 7_000_000,
      motion: "governed machine learning at scale",
      lastActivityDaysAgo: 5,
      lastActivity: "Model-lifecycle workshop with Data & Analytics Technology",
      thesis:
        "Fraud, risk and client analytics teams build models on separate data copies, and every copy has to be governed. A shared feature and model lifecycle is the opening. Seller hypothesis.",
      units: [
        unit("data", "Data & Analytics Technology", "data-ai", "Shared data platforms for the lines of business.", { size: 1.4, short: "Data Tech" }),
        unit("risk", "Risk & Fraud Analytics", "data-ai", "Models for fraud, credit and market risk.", { short: "Risk" }),
        unit("wealth", "Merrill & Private Bank", "revenue", "Advisor and client insight.", { short: "Wealth" }),
      ],
      stakeholders: [
        person("md-data", "Managing Director, Data Platforms", "Technical Buyer", 4, "data", "engaged", "Owns platform standards across the lines of business."),
        person("ml-lead", "Head of Machine Learning Engineering", "Champion", 4, "risk", "engaged", "Wants one path from feature to approved model."),
        person("model-risk", "Director, Model Risk Management", "Security", 3, "risk", "contacted", "Every model needs reproducible training data."),
        person("cdo", "Chief Data Officer", "Economic Buyer", 5, "data", "unworked", "Budget owner for enterprise data platforms."),
      ],
      opportunities: [
        opp("fraud", "Feature and model lifecycle for fraud", "risk", 2_000_000, "Discovery", ["md-data", "ml-lead", "model-risk"], "Scope one fraud model end to end, including model-risk evidence.", "ml-lead"),
      ],
      signals: [signal("Fraud model refresh", "Demo: fraud models are due for a refresh cycle this year.", "ai-initiative", "moderate", "risk")],
      intelligence: [
        intel("Company Scale", "One of the largest US banks", "Bank of America serves consumers, wealth clients, companies and institutions, with Merrill and a private bank in wealth management."),
        intel("Security / Governance", "Model risk management", "Banks must document and validate models. Seller inference: reproducible data and lineage shorten approvals."),
      ],
    },
    {
      id: "tmobile",
      name: "T-Mobile",
      sector: "Telecommunications",
      tier: 1,
      potentialArr: 5_200_000,
      motion: "streaming network analytics",
      lastActivityDaysAgo: 12,
      lastActivity: "Streaming reference architecture shared with Network Analytics",
      thesis:
        "Network telemetry arrives faster than batch warehouses were designed for, and care and marketing want the same signals. Streaming network analytics is the opening. Seller hypothesis.",
      units: [
        unit("network", "Network Analytics", "data-ai", "Telemetry from the radio and core network.", { size: 1.3, short: "Network" }),
        unit("customer", "Customer Insights", "revenue", "Churn, offers and care analytics.", { short: "Customer" }),
        unit("retail", "Retail Operations", "operations", "Store reporting; no initiative identified in this demo.", { dormant: true, short: "Retail" }),
      ],
      stakeholders: [
        person("dir-net", "Director, Network Data Engineering", "Technical Buyer", 4, "network", "engaged", "Needs minutes, not hours, from event to insight."),
        person("principal", "Principal Data Engineer", "Champion", 3, "network", "contacted", "Ran a streaming prototype on cell-site data."),
        person("churn", "Head of Customer Analytics", "Influencer", 4, "customer", "researched", "Wants network experience in churn models."),
        person("vp-data", "VP, Enterprise Data", "Economic Buyer", 5, "network", "unworked", "Owns the enterprise data budget."),
      ],
      opportunities: [
        opp("stream", "Real-time network experience analytics", "network", 1_500_000, "Discovery", ["dir-net", "principal"], "Re-run the streaming prototype on one market's telemetry.", "principal"),
      ],
      signals: [signal("Network experience goals", "Demo: leadership set customer-experience targets tied to network data.", "earnings-priority", "moderate", "network")],
      intelligence: [
        intel("Business Model", "Wireless and home internet", "T-Mobile sells wireless and home internet service across the United States on a nationwide 5G network."),
        intel("Digital Surface", "High-volume telemetry", "Seller inference: network events are a streaming problem first and a reporting problem second."),
      ],
    },
    {
      id: "toyota-na",
      name: "Toyota Motor North America",
      sector: "Automotive",
      tier: 2,
      potentialArr: 4_000_000,
      motion: "connected-vehicle data platform",
      lastActivityDaysAgo: 24,
      lastActivity: "Follow-up sent to the Connected Data platform lead",
      thesis:
        "Vehicle, plant and finance data live in separate systems, yet quality questions cross all three. A connected-vehicle data platform is the opening. Seller hypothesis.",
      units: [
        unit("connected", "Connected Vehicle Data", "data-ai", "Telemetry and quality data from vehicles in service.", { size: 1.2, short: "Connected" }),
        unit("mfg", "Manufacturing Analytics", "operations", "Plant, supplier and quality reporting.", { short: "Manufacturing" }),
        unit("finance", "Financial Services Data", "finance", "Retail lending and lease analytics.", { short: "Finance" }),
      ],
      stakeholders: [
        person("platform", "Manager, Connected Data Platform", "Technical Buyer", 4, "connected", "engaged", "Costs climb with every model year."),
        person("quality", "Senior Manager, Quality Analytics", "Champion", 3, "mfg", "contacted", "Wants field data next to plant data."),
        person("cdo", "Chief Data Officer", "Economic Buyer", 5, "connected", "unworked", "Sets the data strategy for North America."),
      ],
      opportunities: [
        opp("quality", "Early-warning quality analytics", "connected", 1_200_000, "Discovery", ["platform", "quality"], "Revive the thread with a field-to-plant quality example.", "quality"),
      ],
      signals: [signal("Connected services growth", "Demo: more vehicles report data each model year.", "market-expansion", "moderate", "connected")],
      intelligence: [
        intel("Company Scale", "North American operations", "Toyota Motor North America runs sales, engineering and manufacturing across the region, with a financial-services affiliate."),
        intel("Executive Priorities", "Quality and reliability", "Seller inference: catching a quality issue earlier is easier to fund than a platform migration."),
      ],
    },
    {
      id: "home-depot",
      name: "The Home Depot",
      sector: "Home improvement retail",
      tier: 2,
      potentialArr: 4_400_000,
      motion: "demand and inventory forecasting",
      lastActivityDaysAgo: 8,
      lastActivity: "Forecasting deep dive with Supply Chain Data Science",
      thesis:
        "Forecast quality decides whether bulky, seasonal stock is in the right store. Training forecasts on fresher data is the opening; contractor insight is the next step. Seller hypothesis.",
      units: [
        unit("supply", "Supply Chain Data Science", "data-ai", "Demand and inventory models.", { size: 1.2, short: "Supply Chain" }),
        unit("platform", "Data Platform Engineering", "infrastructure", "Cloud data platform and pipelines.", { short: "Platform" }),
        unit("pro", "Pro Customer Analytics", "revenue", "Insight into professional contractors.", { short: "Pro" }),
      ],
      stakeholders: [
        person("ds-dir", "Director, Supply Chain Data Science", "Technical Buyer", 4, "supply", "engaged", "Measured on in-stock rate."),
        person("lead-ds", "Lead Data Scientist, Forecasting", "Champion", 4, "supply", "engaged", "Champion: training runs take most of a night today."),
        person("platform-dir", "Director, Data Platform", "Influencer", 4, "platform", "contacted", "Guards the platform standard and its cost."),
        person("vp", "VP, Data & Analytics", "Economic Buyer", 5, "platform", "unworked", "Approves platform spend."),
      ],
      opportunities: [
        opp("forecast", "Store-level demand forecasting", "supply", 1_600_000, "Qualified", ["ds-dir", "lead-ds", "platform-dir"], "Benchmark one category's forecast against the current pipeline.", "lead-ds"),
      ],
      signals: [signal("Seasonal in-stock push", "Demo: spring in-stock targets were raised.", "earnings-priority", "strong", "supply")],
      intelligence: [
        intel("Business Model", "Do-it-yourself and professional customers", "The Home Depot serves homeowners and professional contractors through stores, online ordering and delivery."),
        intel("Executive Priorities", "Professional contractors", "The company has publicly emphasized growth with professional customers. Seller inference: better contractor insight is a fundable second use case."),
      ],
    },
    {
      id: "hca",
      name: "HCA Healthcare",
      sector: "Hospitals",
      tier: 2,
      potentialArr: 3_400_000,
      motion: "clinical operations data",
      lastActivityDaysAgo: 31,
      lastActivity: "Discovery meeting with Clinical Data Engineering",
      thesis:
        "Hospitals generate the same kinds of data in slightly different shapes. Standardizing it once would help staffing, throughput and quality teams alike. Clinical operations data is the opening. Seller hypothesis.",
      units: [
        unit("clinical", "Clinical Data Engineering", "data-ai", "Standardizes data across hospitals.", { size: 1.2, short: "Clinical Data" }),
        unit("ops", "Hospital Operations Analytics", "operations", "Staffing, throughput and capacity.", { short: "Operations" }),
      ],
      stakeholders: [
        person("dir-clin", "Director, Clinical Data Engineering", "Technical Buyer", 4, "clinical", "engaged", "Maintains hundreds of near-identical feeds."),
        person("ops-lead", "Manager, Throughput Analytics", "Influencer", 3, "ops", "contacted", "Needs same-day numbers, gets yesterday's."),
        person("cio", "Chief Information Officer", "Economic Buyer", 5, "clinical", "unworked", "Owns enterprise systems decisions."),
      ],
      opportunities: [
        opp("feeds", "Standard clinical data feeds", "clinical", 1_000_000, "Discovery", ["dir-clin", "ops-lead"], "Re-engage with a plan to standardize one feed family.", "dir-clin"),
      ],
      signals: [signal("Capacity planning review", "Demo: hospital capacity planning is under review.", "earnings-priority", "weak", "ops")],
      intelligence: [
        intel("Company Scale", "Large US hospital operator", "HCA Healthcare is one of the largest hospital operators in the United States, with affiliated outpatient sites and clinics."),
        intel("Security / Governance", "Protected health information", "HIPAA applies throughout. Seller inference: access control per facility is a first-meeting question."),
      ],
    },
    {
      id: "emerson",
      name: "Emerson",
      sector: "Industrial automation",
      tier: 3,
      potentialArr: 2_200_000,
      motion: "industrial data products",
      lastActivityDaysAgo: 42,
      lastActivity: "Architecture questions received from Industrial Software",
      thesis:
        "Plant historians and software products hold valuable process data that customers increasingly want to analyze. Industrial data products are the opening. Seller hypothesis.",
      units: [
        unit("software", "Industrial Software", "product-engineering", "Optimization and asset-performance software.", { size: 1.2, short: "Software" }),
        unit("it", "Enterprise Data", "data-ai", "Internal reporting and analytics.", { short: "Enterprise Data" }),
      ],
      stakeholders: [
        person("arch", "Chief Architect, Industrial Software", "Technical Buyer", 4, "software", "engaged", "Asked how open table formats fit customer deployments."),
        person("pm", "Product Director, Asset Performance", "Champion", 3, "software", "contacted", "Wants analytics as a product feature."),
        person("cto", "Chief Technology Officer", "Economic Buyer", 5, "software", "unworked", "Sets the software platform direction."),
      ],
      opportunities: [
        opp("embedded", "Embedded analytics for plant data", "software", 750_000, "Discovery", ["arch", "pm"], "Answer the open-format questions; propose a design session.", "pm"),
      ],
      signals: [signal("Software-led strategy", "Demo: software features are prominent in the product roadmap.", "product-launch", "moderate", "software")],
      intelligence: [
        intel("Business Model", "Automation and software", "Emerson sells automation systems, instruments and industrial software to process and discrete manufacturers."),
        intel("Digital Surface", "Process data at the edge", "Seller inference: open formats matter because customers own the plant data."),
      ],
    },
    {
      id: "dollar-general",
      name: "Dollar General",
      sector: "Discount retail",
      tier: 3,
      potentialArr: 1_900_000,
      motion: "store analytics modernization",
      lastActivityDaysAgo: 82,
      lastActivity: "Intro call with Director, Merchandising Analytics",
      thesis:
        "A very large number of small stores makes shrink, pricing and replenishment data-heavy problems. Store analytics modernization is the opening. Seller hypothesis. The thread has gone cold.",
      units: [
        unit("merch", "Merchandising Analytics", "data-ai", "Pricing, assortment and shrink reporting.", { size: 1.1, short: "Merchandising" }),
        unit("it", "Data Infrastructure", "infrastructure", "Warehouse and reporting systems.", { short: "Data Infra" }),
        unit("media", "Media Network", "revenue", "Advertising data; no initiative in this demo.", { dormant: true, short: "Media" }),
      ],
      stakeholders: [
        person("dir-merch", "Director, Merchandising Analytics", "Technical Buyer", 4, "merch", "contacted", "Took an intro call; no follow-up since."),
        person("mgr-it", "Manager, Data Engineering", "Champion", 3, "it", "researched", "Nightly loads overrun into the morning."),
        person("cio", "Chief Information Officer", "Economic Buyer", 5, "it", "unworked", "Owns the modernization budget."),
      ],
      opportunities: [
        opp("shrink", "Store-level shrink analytics", "merch", 600_000, "Discovery", ["dir-merch", "mgr-it"], "Re-open with a short shrink-analytics example.", "mgr-it"),
      ],
      signals: [signal("Shrink reduction target", "Demo: a company-wide shrink target was set.", "earnings-priority", "weak", "merch")],
      intelligence: [
        intel("Company Scale", "Thousands of small stores", "Dollar General operates a very large network of small-format stores, many in rural communities."),
        intel("Executive Priorities", "Back-to-basics execution", "Leadership has publicly focused on store execution. Seller inference: lead with one store problem, not a platform."),
      ],
    },
  ],
};
