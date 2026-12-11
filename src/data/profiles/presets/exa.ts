import type { SellerPreset } from "@/domain/profile";
import { intel, opp, person, signal, unit } from "../dsl";

/**
 * Exa territory: companies whose AI products and research teams depend on
 * fresh, well-sourced knowledge from the web. Target companies are real;
 * theses are seller inference; people, stages and dollars are demo. Nothing
 * here describes an actual customer relationship. (Separate from the app's
 * own optional use of the Exa API for live signals; see src/lib/exa.ts.)
 */
export const exa: SellerPreset = {
  aliases: ["exa", "exa ai", "exa.ai", "exa labs"],
  profile: {
    id: "exa",
    company: "Exa",
    productName: "Exa",
    product: "Web search API built for AI: search, page contents, answers and research for agents and products",
    category: "search infrastructure for AI",
    role: "AE",
    territoryLabel: "Exa Strategic",
    motion: "web knowledge for AI agents",
    icp: "Companies building AI agents or running research-heavy teams that need fresh, relevant and cited web knowledge inside their own products and workflows.",
    valueProps: [
      "Search built for AI agents, returning full page contents",
      "Finds by meaning, not only by keyword",
      "Structured research across companies, people and papers",
      "Enterprise controls, including zero data retention",
    ],
    personas: ["Head of AI / Applied AI", "VP Engineering", "Director, Research & Insights", "Head of Data Products", "CTO"],
    archetype: "ai-platform",
    source: "preset",
  },
  seeds: [
    {
      id: "goldman",
      name: "Goldman Sachs",
      sector: "Investment banking",
      tier: 1,
      potentialArr: 5_000_000,
      motion: "web research for analyst agents",
      lastActivityDaysAgo: 2,
      lastActivity: "Source-quality review with the Applied AI team",
      thesis:
        "Analysts spend hours gathering public information before the thinking starts. Cited web research inside an internal assistant is the opening; monitoring for deal teams is the expansion. Seller hypothesis, not a confirmed opportunity. Transaction Banking is held dormant.",
      units: [
        unit("ai", "Applied AI", "data-ai", "Internal assistant and agent platform. The live evaluation sits here.", { size: 1.4 }),
        unit("research", "Global Investment Research", "data-ai", "Analysts covering companies, sectors and economies.", { short: "Research" }),
        unit("banking", "Investment Banking", "revenue", "Deal teams who profile companies and markets.", { short: "Banking" }),
        unit("txb", "Transaction Banking", "payments", "No research workload in scope for this demo.", { dormant: true, short: "Transaction" }),
      ],
      stakeholders: [
        person("head-ai", "Head of Applied AI Engineering", "Technical Buyer", 4, "ai", "meeting", "Meeting booked to score search results on real analyst questions."),
        person("lead", "Lead Engineer, Agent Platform", "Champion", 4, "ai", "engaged", "Champion: agents fail when the source is stale."),
        person("cio", "Chief Information Officer", "Executive Sponsor", 5, "ai", "unworked", "Sponsor for firm-wide AI tooling. Unworked."),
        person("risk", "Director, Technology Risk", "Security", 3, "ai", "engaged", "Queries can reveal intent, so retention terms come first."),
        person("research-dir", "Director, Research Technology", "Technical Buyer", 4, "research", "researched", "Wants every claim to carry a source."),
        person("banking-md", "Managing Director, Banking Productivity", "Influencer", 4, "banking", "unworked", "Company profiles are rebuilt by hand for each pitch."),
      ],
      opportunities: [
        opp("assistant", "Cited web research in the internal assistant", "ai", 1_500_000, "Qualified", ["head-ai", "lead"], "Score results on fifty analyst questions with the agent team.", "lead"),
        opp("monitor", "Company and market monitoring for deal teams", "banking", 3_000_000, "Forming", ["cio", "risk", "research-dir", "banking-md"], "Working session on monitoring with banking and research.", "risk"),
      ],
      signals: [
        signal("Assistant rollout widens", "Demo: the internal assistant is reaching more divisions.", "ai-initiative", "strong", "ai"),
        signal("Source-citation policy", "Demo: AI output used in research must cite its sources.", "governance", "moderate", "research"),
      ],
      intelligence: [
        intel("Company Scale", "Global financial institution", "Goldman Sachs works across investment banking, markets, and asset and wealth management."),
        intel("AI Adoption", "Internal AI assistant", "The firm has spoken publicly about generative AI tools for employees. Seller inference: fresh external knowledge is the natural next capability."),
        intel("Security / Governance", "Sensitive intent", "Seller inference: a search query can hint at a deal, so zero data retention is a gating requirement."),
      ],
    },
    {
      id: "accenture",
      name: "Accenture",
      sector: "Professional services",
      tier: 1,
      potentialArr: 4_400_000,
      motion: "research agents for client teams",
      lastActivityDaysAgo: 5,
      lastActivity: "Agent-kit requirements gathered with Data & AI",
      thesis:
        "Client teams research industries before every proposal, and agents built for clients need the same web access. One search layer for both is the opening. Seller hypothesis.",
      units: [
        unit("data-ai", "Data & AI", "data-ai", "Builds agent solutions for clients.", { size: 1.4 }),
        unit("research", "Research & Thought Leadership", "business", "Industry research and publications.", { short: "Research" }),
        unit("it", "Global IT", "platform", "Internal tools and the employee assistant.", { short: "IT" }),
      ],
      stakeholders: [
        person("md", "Managing Director, Agent Engineering", "Technical Buyer", 4, "data-ai", "engaged", "Wants components that work for many clients."),
        person("arch", "Principal Architect, Generative AI", "Champion", 4, "data-ai", "engaged", "Keeps the list of approved agent building blocks."),
        person("research-lead", "Director, Research Operations", "Influencer", 4, "research", "contacted", "Teams repeat the same desk research."),
        person("cto", "Chief Technology Officer", "Economic Buyer", 5, "data-ai", "unworked", "Sponsors strategic technology partners."),
      ],
      opportunities: [
        opp("kit", "Search layer for the agent toolkit", "data-ai", 1_300_000, "Discovery", ["md", "arch", "research-lead"], "Confirm toolkit requirements; build one reference agent.", "arch"),
      ],
      signals: [signal("Agent toolkit standard", "Demo: a standard toolkit for client agents is being written.", "vendor-evaluation", "moderate", "data-ai")],
      intelligence: [
        intel("Company Scale", "Global professional services", "Accenture provides strategy, consulting, technology and operations services to large organizations worldwide."),
        intel("AI Adoption", "Large AI practice", "Accenture has publicly invested in data and AI skills. Seller inference: becoming a default component reaches many clients at once."),
      ],
    },
    {
      id: "hubspot",
      name: "HubSpot",
      sector: "Customer platform software",
      tier: 1,
      potentialArr: 3_400_000,
      motion: "company research inside the CRM",
      lastActivityDaysAgo: 12,
      lastActivity: "Enrichment sample shared with AI Product",
      thesis:
        "Sales and marketing agents are only as good as what they know about the prospect. Fresh company research inside the customer record is the opening. Seller hypothesis.",
      units: [
        unit("ai", "AI Product", "product-engineering", "Agents and assistant for go-to-market teams.", { size: 1.2 }),
        unit("data", "Data Enrichment", "data-ai", "Company and contact data.", { short: "Enrichment" }),
        unit("partners", "Partner Ecosystem", "revenue", "App marketplace; no initiative in this demo.", { dormant: true, short: "Partners" }),
      ],
      stakeholders: [
        person("dir", "Director of Engineering, AI", "Technical Buyer", 4, "ai", "engaged", "Needs predictable cost per enriched record."),
        person("pm", "Principal Product Manager, Agents", "Champion", 3, "ai", "contacted", "Prospecting research is a top request."),
        person("data-lead", "Head of Data Products", "Influencer", 4, "data", "researched", "Compares every source on coverage."),
        person("cpto", "Chief Product & Technology Officer", "Economic Buyer", 5, "ai", "unworked", "Owns the AI roadmap."),
      ],
      opportunities: [
        opp("research", "Prospect research for sales agents", "ai", 950_000, "Discovery", ["dir", "pm"], "Compare enrichment on two hundred sample companies.", "pm"),
      ],
      signals: [signal("Agent launches", "Demo: more go-to-market agents are planned.", "product-launch", "moderate", "ai")],
      intelligence: [
        intel("Business Model", "Customer platform for growing companies", "HubSpot sells marketing, sales, service and content software built around a shared CRM."),
        intel("AI Adoption", "Agents for go-to-market teams", "HubSpot has launched AI agents and assistants. Seller inference: small customers have thin data, so outside knowledge matters more."),
      ],
    },
    {
      id: "deloitte",
      name: "Deloitte",
      sector: "Professional services",
      tier: 2,
      potentialArr: 2_800_000,
      motion: "cited desk research",
      lastActivityDaysAgo: 26,
      lastActivity: "Follow-up sent to the AI Platform lead",
      thesis:
        "Audit, tax and advisory work all begin with reading what is public. An assistant that cites its sources is easier to approve than one that does not. Cited desk research is the opening. Seller hypothesis.",
      units: [
        unit("ai", "AI Platform", "data-ai", "Internal generative AI tools.", { size: 1.2 }),
        unit("advisory", "Advisory Research", "business", "Industry and company research.", { short: "Advisory" }),
      ],
      stakeholders: [
        person("lead", "Head of AI Platform", "Technical Buyer", 4, "ai", "engaged", "Will only deploy sources people can check."),
        person("mgr", "Senior Manager, Research Services", "Champion", 3, "advisory", "contacted", "Runs a busy research desk."),
        person("partner", "Chief AI Officer", "Economic Buyer", 5, "ai", "unworked", "Approves firm-wide tools."),
      ],
      opportunities: [
        opp("desk", "Cited desk research assistant", "ai", 800_000, "Discovery", ["lead", "mgr"], "Revive the thread with a fully cited sample brief.", "mgr"),
      ],
      signals: [signal("Responsible AI review", "Demo: internal tools must show where answers come from.", "governance", "moderate", "ai")],
      intelligence: [
        intel("Business Model", "Audit, tax, consulting and advisory", "Deloitte is a global network of member firms providing professional services."),
        intel("Security / Governance", "Client confidentiality", "Seller inference: queries must never expose client names, so retention and logging terms lead the conversation."),
      ],
    },
    {
      id: "moderna",
      name: "Moderna",
      sector: "Biotechnology",
      tier: 2,
      potentialArr: 2_600_000,
      motion: "literature discovery for scientists",
      lastActivityDaysAgo: 8,
      lastActivity: "Literature-search session with Research Informatics",
      thesis:
        "Scientists miss relevant work when it uses different words. Search by meaning across papers and trials is the opening. Seller hypothesis.",
      units: [
        unit("informatics", "Research Informatics", "data-ai", "Tools and data for scientists.", { size: 1.2, short: "Informatics" }),
        unit("digital", "Digital & AI", "platform", "Company-wide AI tools and agents.", { short: "Digital" }),
      ],
      stakeholders: [
        person("dir", "Director, Research Informatics", "Technical Buyer", 4, "informatics", "engaged", "Judges search on what it misses."),
        person("sci", "Principal Scientist, Computational Biology", "Champion", 4, "informatics", "engaged", "Champion: found papers keyword search had missed."),
        person("ai-lead", "Head of AI Products", "Influencer", 4, "digital", "contacted", "Runs the internal agent catalogue."),
        person("cdo", "Chief Digital Officer", "Economic Buyer", 5, "digital", "unworked", "Funds AI tools across the company."),
      ],
      opportunities: [
        opp("literature", "Semantic literature search for R&D", "informatics", 850_000, "Qualified", ["dir", "sci", "ai-lead"], "Compare recall on ten scientist-written questions.", "sci"),
      ],
      signals: [signal("Research agent pilots", "Demo: scientists are piloting literature agents.", "ai-initiative", "strong", "informatics")],
      intelligence: [
        intel("Company Scale", "mRNA medicines company", "Moderna develops vaccines and medicines based on messenger RNA."),
        intel("AI Adoption", "Broad employee AI use", "Moderna has spoken publicly about wide internal use of AI assistants. Seller inference: the platform exists, so better sources can plug straight in."),
      ],
    },
    {
      id: "dropbox",
      name: "Dropbox",
      sector: "Content software",
      tier: 2,
      potentialArr: 2_300_000,
      motion: "web results beside workplace search",
      lastActivityDaysAgo: 32,
      lastActivity: "Discovery meeting with Search Engineering",
      thesis:
        "Workplace search answers what the company knows; many questions also need the web. Adding trusted web results beside internal ones is the opening. Seller hypothesis.",
      units: [
        unit("search", "Search Engineering", "product-engineering", "Workplace search and answers.", { size: 1.2, short: "Search" }),
        unit("ml", "Machine Learning", "data-ai", "Ranking and retrieval models.", { short: "ML" }),
      ],
      stakeholders: [
        person("mgr", "Engineering Manager, Search", "Technical Buyer", 4, "search", "engaged", "Wants web results that match internal quality."),
        person("ml-lead", "Senior Staff Engineer, Retrieval", "Influencer", 3, "ml", "contacted", "Blends results from many sources."),
        person("vp", "VP, Engineering", "Economic Buyer", 5, "search", "unworked", "Owns product engineering priorities."),
      ],
      opportunities: [
        opp("blend", "Web results in workplace answers", "search", 700_000, "Discovery", ["mgr", "ml-lead"], "Re-engage with a blended-results prototype.", "mgr"),
      ],
      signals: [signal("Search roadmap review", "Demo: the search roadmap is under review.", "vendor-evaluation", "weak", "search")],
      intelligence: [
        intel("Digital Surface", "Files and workplace search", "Dropbox offers file storage and collaboration, along with AI-powered search across work apps."),
        intel("Competitive Environment", "Crowded workplace search", "Seller inference: answer quality is the main difference between products that index the same files."),
      ],
    },
    {
      id: "expedia",
      name: "Expedia Group",
      sector: "Online travel",
      tier: 3,
      potentialArr: 1_700_000,
      motion: "fresh local knowledge for trip planning",
      lastActivityDaysAgo: 43,
      lastActivity: "Freshness questions received from Traveler AI",
      thesis:
        "Trip advice goes out of date quickly: closures, events and openings live on the open web. Fresh local knowledge is the opening. Seller hypothesis.",
      units: [
        unit("ai", "Traveler AI", "product-engineering", "Planning and assistance features.", { size: 1.2 }),
        unit("content", "Destination Content", "revenue", "Guides and property content.", { short: "Content" }),
      ],
      stakeholders: [
        person("dir", "Director, Traveler AI", "Technical Buyer", 4, "ai", "engaged", "Asked how fresh results are for local events."),
        person("content-lead", "Senior Manager, Destination Content", "Champion", 3, "content", "contacted", "Cannot refresh every guide by hand."),
        person("cto", "Chief Technology Officer", "Economic Buyer", 5, "ai", "unworked", "Sets technology priorities."),
      ],
      opportunities: [
        opp("local", "Fresh local knowledge for trip planning", "ai", 550_000, "Discovery", ["dir", "content-lead"], "Answer the freshness questions with three sample cities.", "content-lead"),
      ],
      signals: [signal("Planning assistant roadmap", "Demo: trip-planning assistance is a roadmap theme.", "product-launch", "moderate", "ai")],
      intelligence: [
        intel("Business Model", "Portfolio of travel brands", "Expedia Group owns Expedia, Hotels.com and Vrbo, and provides travel technology to partners."),
        intel("AI Adoption", "Trip-planning assistance", "Online travel companies are adding AI planning features. Seller inference: outdated advice costs more trust than no advice."),
      ],
    },
    {
      id: "mayo",
      name: "Mayo Clinic",
      sector: "Health care",
      tier: 3,
      potentialArr: 1_400_000,
      motion: "evidence search for researchers",
      lastActivityDaysAgo: 83,
      lastActivity: "Intro call with Library & Evidence Services",
      thesis:
        "Researchers and librarians review large volumes of published evidence. Non-clinical evidence search is a careful first step. Seller hypothesis. The thread has gone cold.",
      units: [
        unit("library", "Library & Evidence Services", "data-ai", "Evidence reviews for researchers.", { size: 1.1, short: "Evidence" }),
        unit("platform", "Digital Platform", "platform", "Data and AI platforms.", { short: "Digital" }),
        unit("education", "Education", "people", "Training programs; no initiative in this demo.", { dormant: true }),
      ],
      stakeholders: [
        person("dir", "Director, Evidence Services", "Technical Buyer", 4, "library", "contacted", "Took an intro call; no follow-up since."),
        person("info", "Senior Research Informationist", "Champion", 3, "library", "researched", "Builds long keyword searches by hand."),
        person("cdo", "Chief Digital Officer", "Economic Buyer", 5, "platform", "unworked", "Owns digital investments."),
      ],
      opportunities: [
        opp("evidence", "Evidence search for research teams", "library", 400_000, "Discovery", ["dir", "info"], "Re-open with a literature-review example, research use only.", "info"),
      ],
      signals: [signal("Evidence review backlog", "Demo: requests for evidence reviews outpace capacity.", "hiring-surge", "weak", "library")],
      intelligence: [
        intel("Company Scale", "Nonprofit academic medical center", "Mayo Clinic combines patient care, research and education, with major campuses in Minnesota, Arizona and Florida."),
        intel("Security / Governance", "Clinical boundaries", "Seller inference: keep the first use case in research, well away from clinical decisions."),
      ],
    },
  ],
};
