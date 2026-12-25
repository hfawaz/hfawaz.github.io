export const profile = {
  name: 'Hassan Ismail Fawaz',
  headline: 'Founder & Forward Deployed Engineering Lead',
  specialization: 'Cloud, Solution & AI Architect',
  role: 'Forward Deployed AI Engineering Lead',
  organization: 'GOSI',
  organizationUrl: 'https://gosi.gov.sa/',
  location: 'Riyadh, Saudi Arabia',
  citizenship: 'French citizen',
  email: 'hassanismailfawaz@gmail.com',
  cv: '/cv.pdf',
  description:
    'Founder of GetBetter and Forward Deployed AI Engineering Lead in Riyadh. I build AI products from zero to one and lead enterprise AI delivery from discovery to production.',
  links: [
    {
      label: 'Google Scholar',
      icon: 'scholar' as const,
      url: 'https://scholar.google.com/citations?user=oUrGNaoAAAAJ&hl=en',
    },
    {
      label: 'GitHub',
      icon: 'github' as const,
      url: 'https://github.com/hfawaz',
    },
    {
      label: 'LinkedIn',
      icon: 'linkedin' as const,
      url: 'https://www.linkedin.com/in/h-fawaz/',
    },
    {
      label: 'ORCID',
      icon: 'orcid' as const,
      url: 'https://orcid.org/0000-0003-1384-5996',
    },
    {
      label: 'arXiv',
      icon: 'arxiv' as const,
      url: 'https://arxiv.org/a/ismailfawaz_h_1.html',
    },
    {
      label: 'dblp',
      icon: 'dblp' as const,
      url: 'https://dblp.uni-trier.de/pers/hd/f/Fawaz:Hassan_Ismail',
    },
    {
      label: 'ResearchGate',
      icon: 'researchgate' as const,
      url: 'https://www.researchgate.net/profile/Hassan_Ismail_Fawaz2',
    },
    {
      label: 'Semantic Scholar',
      icon: 'semanticscholar' as const,
      url: 'https://www.semanticscholar.org/author/Hassan-Ismail-Fawaz/19302914',
    },
    {
      label: 'Hugging Face',
      icon: 'huggingface' as const,
      url: 'https://huggingface.co/hfawaz',
    },
    {
      label: 'X / Twitter',
      icon: 'x' as const,
      url: 'https://twitter.com/hassanfawaz93',
    },
  ],
};

export const gosiBrain = {
  name: 'GOSI Brain',
  url: 'https://my.gov.sa/en/news/678306',
  usage: '1.4M+ API requests and 28B+ tokens monthly',
};

export const product = {
  name: 'GetBetter',
  url: 'https://getbetter.live/',
  role: 'Founder & Technical Lead',
  tagline: 'AI esports coaching for Rocket League.',
  description:
    'I founded GetBetter to turn Unreal Engine Rocket League replay telemetry into free deterministic skill metrics, interactive 3D playback, and evidence-grounded AI coaching across kickoffs, shooting, goalkeeping, challenges, recovery, and positioning—paired with a Windows desktop auto-uploader and 6-skill progress dashboard.',
};

export const experience: {
  id: string;
  company: string;
  role: string;
  dates: string;
  location: string;
  highlights: string[];
  url?: string;
  link?: { label: string; url: string };
}[] = [
  {
    id: 'gosi',
    company: 'GOSI (General Organization for Social Insurance)',
    role: profile.role,
    dates: 'Feb 2025 – Present',
    location: profile.location,
    url: profile.organizationUrl,
    link: { label: 'GOSI Brain announcement', url: gosiBrain.url },
    highlights: [
      'Lead the GenAI engineering team delivering GOSI Brain from discovery and solution design through production deployment for an organization of 3,000+ employees.',
      'Work with business teams to turn operational problems into engineering requirements, prioritize 47 agentic AI use cases, and define the delivery roadmap.',
      'Build retrieval-augmented generation (RAG) applications and agent workflows on shared microservices. Integrate agents with enterprise systems through APIs and Model Context Protocol (MCP), with secure authentication and access controls.',
      `Scale GPU inference on Google Cloud using Kubernetes and vLLM. The platform handled ${gosiBrain.usage}.`,
      'Tune throughput, concurrency, and time to first token; set AI governance for evaluation, observability, and deployment.',
    ],
  },
  {
    id: 'getbetter',
    company: 'GetBetter (getbetter.live)',
    role: 'Founder & Technical Lead',
    dates: 'Nov 2025 – Present',
    location: profile.location,
    url: product.url,
    link: { label: 'Visit getbetter.live', url: product.url },
    highlights: [
      'Founded and launched getbetter.live, an AI esports coaching SaaS turning Rocket League replay telemetry into free skill metrics, 3D playback, and paid coaching.',
      'Mastered agentic coding via custom skills (worktrees, Chromium MCP) where agents watch gameplay videos and 3D playback to build visual ground-truth datasets and measure detector precision/recall beyond unit tests.',
      'Architected an evidence-first AI engine pairing deterministic telemetry analysis with parallel specialized Gemini coaches, strict output validation, and voice narration.',
      'Built the full stack and growth loops: FastAPI/PostgreSQL, React/Three.js 3D viewer, Windows auto-uploader, Stripe/PayPal credit checkout, referrals, PostHog, and email campaigns.',
      'Deployed on GCP (Cloud Run, Cloud SQL, GCS) with GitHub Actions CI/CD, Alembic migrations, and 2,700+ tests.',
    ],
  },
  {
    id: 'advisory',
    company: 'Self-employed',
    role: 'Enterprise AI Solutions & Strategy Advisor',
    dates: 'Feb 2025 – Present',
    location: 'Middle East',
    highlights: [
      'Advise executives and directors on GenAI adoption and explain technical feasibility, limitations, and architecture trade-offs to business and engineering stakeholders.',
      'Translate enterprise requirements into solution architectures and implementation roadmaps.',
      'Design pricing models that account for infrastructure, inference, and deployment costs. Write and review technical proposals and business cases to support funding decisions.',
    ],
  },
  {
    id: 'aramco',
    company: 'Aramco',
    role: 'Senior Forward Deployed AI Engineer',
    dates: 'Feb 2024 – Feb 2025',
    location: 'Al Khobar, Saudi Arabia',
    highlights: [
      'Led on-site GenAI delivery for Aramco. Translated requirements into solution designs and deployed applications in Aramco’s environment.',
      'Built RAG pipelines over enterprise knowledge and benchmarked large language models (LLMs), embedding models, and vector databases for quality and performance.',
      'Scaled and load-balanced LLM serving, optimized inference, and maintained live applications through LLMOps.',
      'Built data pipelines for completion and instruction tuning. Adapted embedding models and LLMs with LoRA and ran fine-tuning with Slurm on an on-premises cluster of more than 300 NVIDIA H100 GPUs.',
    ],
  },
  {
    id: 'ericsson',
    company: 'Ericsson',
    role: 'Senior Machine Learning Engineer',
    dates: 'May 2022 – Jan 2024',
    location: 'Paris, France',
    url: 'https://www.ericsson.com/en',
    link: {
      label: 'Transfer learning research project',
      url: 'https://github.com/EricssonResearch/UDA-4-TSC',
    },
    highlights: [
      'Scaled a deep learning MLOps platform on AWS-managed Kubernetes. Set up CI/CD for infrastructure as code and reproducible experiments with Docker and Kubeflow.',
      'Implemented MLflow for experiment tracking and model serving. Built a Kafka-integrated microservice to manage models throughout their lifecycle.',
      'Led a transfer learning research project, set its roadmap, and scaled experiments on Kubernetes. Reviewed code and mentored PhD students and data scientists.',
      'Built Spark pipelines to extract and normalize Parquet data for time series clustering and forecasting.',
    ],
  },
  {
    id: 'besedo',
    company: 'Besedo',
    role: 'Machine Learning Engineer',
    dates: 'Oct 2020 – Apr 2022',
    location: 'Paris, France',
    url: 'https://besedo.com/',
    link: { label: 'Hugging Face dataset contributions', url: '#open-source' },
    highlights: [
      'Evaluated NLP transformers for text classification in automated content moderation and built microservices for live computer vision inference.',
      'Monitored production model accuracy and investigated data and concept drift, including shifts in inputs and labels.',
      'Mentored junior data scientists and linguists and contributed to Hugging Face’s open-source datasets.',
    ],
  },
];

export const earlierExperience = [
  {
    role: 'Visiting Machine Learning Researcher',
    company: 'Monash University',
    location: 'Melbourne, Australia',
    dates: 'Nov – Dec 2019',
    detail:
      'Applied machine learning to classify time series from satellite imagery.',
  },
  {
    role: 'Deep Learning Lecturer',
    company: 'Université de Haute-Alsace',
    location: 'Mulhouse, France',
    dates: 'Sep 2018 – 2021',
    detail: 'Taught advanced deep learning at ENSISA.',
  },
  {
    role: 'Software Developer Intern',
    company: 'Orange Labs',
    location: 'Nice, France',
    dates: 'Mar – Sep 2017',
    detail: 'Built a Java recommendation engine using RDF triples.',
  },
];

export const projects = [
  {
    number: '01',
    category: 'TIME SERIES · DEEP LEARNING',
    title: 'InceptionTime',
    description:
      'An ensemble of deep convolutional networks for scalable time series classification, with an open-source implementation of the research.',
    url: 'https://github.com/hfawaz/InceptionTime',
    label: 'Explore the code',
    paper: 'ismailFawaz2020incpetionTime',
    figure: {
      src: '/figures/inception-module.svg',
      width: 406,
      height: 160,
      alt: 'Inception module with a bottleneck, parallel convolutions of different lengths, and max pooling.',
      caption: 'Fig. 2 \u00b7 Inside an Inception module',
      pdf: 'https://arxiv.org/pdf/1909.04939v3#page=6',
    },
  },
  {
    number: '02',
    category: 'RESEARCH · REPRODUCIBILITY',
    title: 'Deep learning for time series',
    description:
      'An open-source benchmark accompanying our review: 8,730 trained models evaluated across 97 time series datasets.',
    url: 'https://github.com/hfawaz/dl-4-tsc',
    label: 'Explore the benchmark',
    paper: 'ismailfawaz2018deep',
    figure: {
      src: '/figures/classifier-comparison.svg',
      width: 382,
      height: 83,
      alt: 'Critical difference diagram comparing nine deep learning classifiers on the UCR/UEA time series archive, with ResNet and FCN ranked highest.',
      caption: 'Fig. 7 \u00b7 Comparing nine deep classifiers',
      pdf: 'https://arxiv.org/pdf/1809.04356v4#page=22',
    },
  },
  {
    number: '03',
    category: 'TRANSFER LEARNING · BENCHMARKS',
    title: 'Learning across domains',
    description:
      'A benchmark of deep unsupervised domain adaptation methods for time series classification.',
    url: 'https://github.com/EricssonResearch/UDA-4-TSC',
    label: 'Explore the benchmark',
    paper: 'Ismail-Fawaz2025DeepUnsupervised',
    figure: {
      src: '/figures/domain-shifts.svg',
      width: 317,
      height: 146,
      alt: 'Source and target time series illustrating temporal shift along the time axis and feature shift in signal values.',
      caption: 'Fig. 1 \u00b7 Temporal and feature shifts',
      pdf: 'https://arxiv.org/pdf/2312.09857v3#page=4',
    },
  },
];
