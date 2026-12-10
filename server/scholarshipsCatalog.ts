import { type Scholarship } from '../src/shared/schemas.ts';

export const CURATED_SCHOLARSHIPS: Scholarship[] = [
  {
    externalId: 'fulbright-pakistan-usefp',
    title: 'Fulbright Student Program (Master’s & PhD)',
    organization: 'USEFP / U.S. Department of State',
    country: 'United States',
    degreeLevels: ['MASTER', 'PHD', 'GRADUATED'],
    fields: ['All Disciplines', 'Engineering', 'Computer Science', 'Social Sciences', 'Public Policy'],
    eligibility:
      'Pakistani citizens with a 16-year Bachelor’s degree (Master’s) or 18-year Master’s/MPhil (PhD), strong academic record, and GRE scores.',
    deadline: 'Annual (May cycle)',
    url: 'https://www.usefp.org/scholarships/fulbright-degree.cfm',
    isInternational: true,
    description:
      'Fully funded graduate fellowship covering tuition, airfare, health insurance, and living stipend at accredited U.S. universities, with a two-year home-country return commitment to Pakistan.',
  },
  {
    externalId: 'chevening-uk-pakistan',
    title: 'Chevening Scholarships (Pakistan)',
    organization: 'UK Foreign, Commonwealth & Development Office',
    country: 'United Kingdom',
    degreeLevels: ['MASTER', 'GRADUATED'],
    fields: ['All Disciplines', 'Policy', 'Technology', 'Business', 'Climate', 'Law'],
    eligibility:
      'Pakistani citizens with an undergraduate degree, at least two years (2,800 hours) of work experience, and unconditional UK Master’s offers.',
    deadline: 'Annual (November cycle)',
    url: 'https://www.chevening.org/scholarship/pakistan/',
    isInternational: true,
    description:
      'Full funding for any one-year taught Master’s degree at a UK university, covering university tuition fees, monthly living allowance, and return flights.',
  },
  {
    externalId: 'erasmus-mundus-joint-masters',
    title: 'Erasmus Mundus Joint Master Scholarships',
    organization: 'European Commission',
    country: 'European Union (Multi-Country)',
    degreeLevels: ['MASTER', 'GRADUATED'],
    fields: ['Engineering', 'AI & Data Science', 'Environmental Science', 'Economics', 'Humanities'],
    eligibility:
      'Bachelor’s degree holders or final-year undergraduate students from Pakistan meeting program-specific academic and English proficiency criteria.',
    deadline: 'Varies by program (Dec – Feb)',
    url: 'https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en',
    isInternational: true,
    description:
      'Prestigious EU-funded scholarships enabling students to study across at least two European universities with full tuition waivers, travel allowance, and €1,400/month stipend.',
  },
  {
    externalId: 'daad-epos-germany',
    title: 'DAAD Development-Related Postgraduate Courses (EPOS)',
    organization: 'DAAD German Academic Exchange Service',
    country: 'Germany',
    degreeLevels: ['MASTER', 'PHD', 'GRADUATED'],
    fields: ['Engineering', 'Renewable Energy', 'Urban Planning', 'Public Health', 'Economics'],
    eligibility:
      'Graduates from developing countries including Pakistan with a Bachelor’s degree and at least two years of relevant professional experience.',
    deadline: 'Varies by university (Aug – Oct)',
    url: 'https://www.daad.de/en/studying-in-germany/scholarships/daad-scholarships/',
    isInternational: true,
    description:
      'Covers monthly living stipend, travel, and health insurance for structured Master’s and PhD programs at public German universities.',
  },
  {
    externalId: 'commonwealth-masters-pakistan',
    title: 'Commonwealth Master’s & PhD Scholarships',
    organization: 'Commonwealth Scholarship Commission & HEC Pakistan',
    country: 'United Kingdom',
    degreeLevels: ['MASTER', 'PHD', 'GRADUATED'],
    fields: ['STEM', 'Healthcare', 'Education', 'Agriculture', 'Governance'],
    eligibility:
      'Pakistani citizens nominated through HEC Pakistan meeting academic merit thresholds and demonstrating development impact.',
    deadline: 'Annual (October cycle)',
    url: 'https://cscuk.fcdo.gov.uk/scholarships/',
    isInternational: true,
    description:
      'Fully funded UK postgraduate awards jointly coordinated with HEC Pakistan covering tuition, airfare, and living expenses.',
  },
  {
    externalId: 'hec-indigenous-phd-pakistan',
    title: 'HEC Indigenous PhD Fellowship Program',
    organization: 'Higher Education Commission (HEC) Pakistan',
    country: 'Pakistan',
    degreeLevels: ['PHD', 'MASTER'],
    fields: ['Science & Technology', 'Engineering', 'Social Sciences', 'Management Sciences'],
    eligibility:
      'Pakistani/AJK nationals holding 16–18 years of education who clear the HAT test and enroll in recognized Pakistani universities.',
    deadline: 'Rolling / Annual HEC call',
    url: 'https://www.hec.gov.pk/english/scholarshipsgrants/IPFP/Pages/default.aspx',
    isInternational: false,
    description:
      'Supports doctoral scholars across Pakistani public and private universities with tuition coverage, monthly stipend, and research grants.',
  },
  {
    externalId: 'hec-overseas-scholarships',
    title: 'HEC Overseas Scholarships for MS/MPhil & PhD',
    organization: 'Higher Education Commission (HEC) Pakistan',
    country: 'Multiple Partner Countries',
    degreeLevels: ['MASTER', 'PHD', 'GRADUATED'],
    fields: ['Priority STEM Fields', 'AI', 'Materials Science', 'Biotechnology', 'Energy'],
    eligibility:
      'Pakistani nationals meeting HEC CGPA and HAT score requirements in selected priority disciplines.',
    deadline: 'Per HEC public announcement',
    url: 'https://www.hec.gov.pk/english/scholarshipsgrants/ossphase3/Pages/default.aspx',
    isInternational: true,
    description:
      'Government of Pakistan scholarships sponsoring top scholars for MS/PhD studies at partner universities in Europe, East Asia, and North America.',
  },
  {
    externalId: 'turkiye-burslari-pakistan',
    title: 'Türkiye Bursları Government Scholarships',
    organization: 'Presidency for Turks Abroad and Related Communities (YTB)',
    country: 'Türkiye',
    degreeLevels: ['BACHELOR', 'MASTER', 'PHD', 'GRADUATED'],
    fields: ['All Disciplines', 'Engineering', 'Medicine', 'Social Sciences', 'Architecture'],
    eligibility:
      'Pakistani applicants meeting minimum academic GPA thresholds (70% undergraduate, 75% graduate) within age limits.',
    deadline: 'Annual (Jan – Feb)',
    url: 'https://www.turkiyeburslari.gov.tr/',
    isInternational: true,
    description:
      'Comprehensive Turkish government scholarship including university placement, full tuition, dormitory accommodation, monthly stipend, one-year Turkish language course, and flights.',
  },
  {
    externalId: 'mext-japan-pakistan',
    title: 'MEXT Japanese Government Research & Undergraduate Scholarships',
    organization: 'Ministry of Education, Culture, Sports, Science and Technology (Japan)',
    country: 'Japan',
    degreeLevels: ['BACHELOR', 'MASTER', 'PHD', 'GRADUATED'],
    fields: ['Engineering', 'Robotics', 'Natural Sciences', 'Economics', 'Humanities'],
    eligibility:
      'Pakistani nationals applying via the Embassy of Japan in Islamabad (or university recommendation) meeting academic criteria.',
    deadline: 'Annual (May – June Embassy track)',
    url: 'https://www.pk.emb-japan.go.jp/itpr_en/education.html',
    isInternational: true,
    description:
      'Full Japanese government scholarship covering tuition, monthly living stipend, arrival/return airfare, and preparatory Japanese language training.',
  },
  {
    externalId: 'lums-nop-pakistan',
    title: 'LUMS National Outreach Programme (NOP)',
    organization: 'Lahore University of Management Sciences',
    country: 'Pakistan',
    degreeLevels: ['BACHELOR'],
    fields: ['Computer Science', 'Business', 'Economics', 'Law', 'Humanities', 'Engineering'],
    eligibility:
      'Talented undergraduate applicants from across Pakistan demonstrating financial need and strong academic achievement.',
    deadline: 'Annual (Spring cycle)',
    url: 'https://nop.lums.edu.pk/',
    isInternational: false,
    description:
      'Full 100%+ tuition, hostel, and stipend support for talented Pakistani students pursuing undergraduate degrees at LUMS.',
  },
  {
    externalId: 'peef-merit-scholarships',
    title: 'PEEF Merit & Master’s Level Scholarships',
    organization: 'Punjab Educational Endowment Fund',
    country: 'Pakistan',
    degreeLevels: ['BACHELOR', 'MASTER'],
    fields: ['All Disciplines', 'Engineering', 'IT', 'Medicine', 'Social Sciences'],
    eligibility:
      'Domicile holders of Punjab (and partner provincial quotas) enrolled in recognized Pakistani universities meeting income and academic score thresholds.',
    deadline: 'Annual university nomination cycle',
    url: 'https://www.peef.org.pk/',
    isInternational: false,
    description:
      'Provincial merit-cum-need endowment stipends supporting undergraduate and Master’s students at public and partner universities in Pakistan.',
  },
  {
    externalId: 'australia-awards-pakistan',
    title: 'Australia Awards Scholarships (Pakistan)',
    organization: 'Australian Department of Foreign Affairs and Trade',
    country: 'Australia',
    degreeLevels: ['MASTER', 'GRADUATED'],
    fields: ['Agriculture', 'Water Resources', 'Climate Change', 'Public Health', 'Governance'],
    eligibility:
      'Pakistani citizens residing in Pakistan with relevant work experience in priority development sectors.',
    deadline: 'Annual (April cycle)',
    url: 'https://www.australiaawardspakistan.org/',
    isInternational: true,
    description:
      'Long-term development awards funding Master’s degrees at Australian universities with full tuition, living allowance, and return travel.',
  },
];
