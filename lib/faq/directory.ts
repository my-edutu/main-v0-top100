export type FaqLink = {
  label: string
  href: string
}

export type FaqItem = {
  id: string
  question: string
  answer: string
  links?: FaqLink[]
}

export type FaqGroup = {
  id: string
  title: string
  items: FaqItem[]
}

export function faqSchemaQuestions(groups: FaqGroup[]) {
  return groups.flatMap(group => group.items.map(item => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: { '@type': 'Answer', text: item.answer },
  })))
}

// These source-specific collections also power the corresponding programme
// pages. Keep questions here so the directory and those pages stay in step.
export const applicationFaqs: FaqItem[] = [
  {
    id: '2026-cohort-eligibility',
    question: 'Who can apply for the 2026 awardee cohort?',
    answer: 'The 2026 awardee route is for first-class graduates and emerging leaders already building measurable impact in their communities, campuses, or industries. Check the application for the eligibility and availability of the intake you are considering.',
    links: [{ label: 'Awardee application information', href: '/apply' }],
  },
  {
    id: 'organisation-partnership',
    question: 'Can an organisation or brand partner with Top100?',
    answer: 'Yes. Use the partnership route to share sponsorship goals, collaboration ideas, campaign concepts, or ecosystem support opportunities with the team.',
    links: [{ label: 'Partner with Top100', href: '/partnership' }],
  },
  {
    id: 'application-review',
    question: 'How does the review process work?',
    answer: 'Each submission is reviewed by the Top100 team, then routed to the right lead for follow-up, shortlisting, or the next conversation.',
    links: [{ label: 'Explore application routes', href: '/get-started' }],
  },
  {
    id: 'application-received',
    question: 'How will I know if my application has been received?',
    answer: 'The team reviews submissions and follows up by email when there is a decision or next step. If you need help with an application, contact the team and include the route you applied through.',
    links: [{ label: 'Contact the team', href: 'mailto:partnership@top100afl.com?subject=Application%20enquiry' }],
  },
]

export const awardPaymentFaqs: FaqItem[] = [
  {
    id: 'recognition-and-payment',
    question: 'Does payment determine whether I receive the recognition?',
    answer: 'No. Your Africa Future Leaders recognition has already been awarded. Payment is only for receiving the physical award.',
    links: [{ label: 'Sign in to view your award', href: '/dashboard/me/award' }],
  },
  {
    id: 'physical-award-fee',
    question: 'What does the physical award fee cover?',
    answer: 'It covers the physical Africa Future Leaders award only.',
    links: [{ label: 'Sign in to view your award', href: '/dashboard/me/award' }],
  },
  {
    id: 'physical-award-price',
    question: 'How much is the physical award fee?',
    answer: 'The payment screen shows the fee in each available currency before you continue to secure checkout.',
    links: [{ label: 'Sign in to view your award', href: '/dashboard/me/award' }],
  },
  {
    id: 'payment-confirmation',
    question: 'When is my payment confirmed?',
    answer: 'Africa Future Leaders verifies completed payments with the payment provider. Your status updates when confirmation arrives. If it is still processing, return to your award page later to check again.',
    links: [{ label: 'Sign in to check your payment', href: '/dashboard/me/award' }],
  },
  {
    id: 'payment-retry',
    question: 'I cancelled or my payment failed. Can I try again?',
    answer: 'If the attempt is marked cancelled or failed, you can start another checkout. If it is still processing or confirming, wait for an update or contact the team before trying again.',
    links: [
      { label: 'Sign in to check your payment', href: '/dashboard/me/award' },
      { label: 'Contact the award team', href: 'mailto:nigeriatop100@gmail.com?subject=Award%20payment%20help' },
    ],
  },
  {
    id: 'award-delivery',
    question: 'How do I arrange delivery?',
    answer: 'After completing the physical award fee, enter your Nigerian street address to see a live GIG shipping quote. You can then contact our team to arrange delivery.',
    links: [{ label: 'Sign in to view your award', href: '/dashboard/me/award' }],
  },
]

// The original summit FAQ describes the 2025 edition. It is kept as an
// archive, rather than presented as a promise for a later event.
export const summitFaqs: FaqItem[] = [
  {
    id: 'summit-2025-attendance',
    question: 'Who can attend the Africa Future Leaders Summit 2025?',
    answer: 'The 2025 summit was intended for Top100 awardees, alumni, invited student leaders, ecosystem partners, investors, and organisations aligned with its themes. Attendance for other editions may differ.',
    links: [{ label: 'Explore Top100 events', href: '/events' }],
  },
  {
    id: 'summit-2025-hybrid',
    question: 'Is the summit hybrid?',
    answer: 'The 2025 summit was planned as a hybrid event, with an in-person experience in Lagos and a digital platform for remote participants. Check each event’s details for its format and location.',
    links: [{ label: 'Explore Top100 events', href: '/events' }],
  },
  {
    id: 'summit-2025-showcase',
    question: 'How are showcase teams selected?',
    answer: 'For the 2025 summit, showcase selection considered innovation, impact, and scalability. Shortlisted teams were to receive mentor support and storytelling coaching. Check the relevant event page for the criteria of a future showcase.',
    links: [{ label: 'Explore Top100 events', href: '/events' }],
  },
  {
    id: 'summit-2025-travel',
    question: 'Are travel scholarships available?',
    answer: 'The 2025 summit plans included limited travel and accommodation grants for awardees and community partners based on need and programme alignment. Funding for other events depends on the relevant programme.',
    links: [{ label: 'Explore Top100 events', href: '/events' }],
  },
  {
    id: 'summit-2025-partner-session',
    question: 'Can my organisation host a session?',
    answer: 'Partners can contact the team to discuss co-creating labs, fireside chats, or meetups aligned with a summit programme.',
    links: [{ label: 'Partner with Top100', href: '/partnership' }],
  },
  {
    id: 'summit-2025-deadline',
    question: 'What is the registration deadline?',
    answer: 'For the 2025 summit, priority registration was due to close eight weeks before the event, with late submissions considered subject to capacity. Check the event page for deadlines for another edition.',
    links: [{ label: 'Explore Top100 events', href: '/events' }],
  },
  {
    id: 'summit-2025-recordings',
    question: 'Will sessions be recorded?',
    answer: 'The 2025 summit planned to record keynotes and selected panels for registered participants, while some roundtables were to remain off the record. Recording arrangements can differ by event.',
    links: [{ label: 'Explore Top100 events', href: '/events' }],
  },
  {
    id: 'summit-volunteering',
    question: 'How can I volunteer?',
    answer: 'Volunteers can support programme production, hospitality, and storytelling. Explore general volunteer roles on the careers page. Summit-specific applications depend on the event and may not be open.',
    links: [{ label: 'Explore community roles', href: '/careers#opportunities' }],
  },
]

export const project100Faqs: FaqItem[] = [
  {
    id: 'project100-join',
    question: 'How do I join a community?',
    answer: 'Use the join form to enter your name and email. After you verify your email, choose your community or follow the invitation from a member.',
    links: [{ label: 'Join a Project100 community', href: '/project100/join' }],
  },
  {
    id: 'project100-joining-cost',
    question: 'Do I need to pay to join?',
    answer: 'Joining is free. You can help by volunteering locally, posting an update or contributing to your community’s school goal.',
    links: [{ label: 'Join a Project100 community', href: '/project100/join' }],
  },
  {
    id: 'project100-contributions',
    question: 'What does a contribution pay for?',
    answer: 'Each community sets a local goal. Support can cover school fees, uniforms and learning materials. Open a community’s report to see its goal and funding information.',
    links: [{ label: 'See community reports', href: '/initiatives/project100#reports' }],
  },
  {
    id: 'project100-stories',
    question: 'How do I share a story from my community?',
    answer: 'Open your community’s card and select “Post an update”. Sign in to write your update or add a photo. Choose public sharing only when you have permission to publish the story and any photo.',
    links: [{ label: 'Explore Project100', href: '/initiatives/project100' }],
  },
]

export const interviewFaqs: FaqItem[] = [
  {
    id: 'interview-length',
    question: 'How long does the interview take?',
    answer: 'About 30 minutes of recording, plus a short call beforehand so you know the questions. We edit it down to roughly 15–20 minutes.',
    links: [{ label: 'Explore Impact Interviews', href: '/interviews' }],
  },
  {
    id: 'interview-location',
    question: 'Where is it recorded?',
    answer: 'Remotely, over video. If you are at one of our summits or festivals we may record in person instead — we will tell you if that option is open.',
    links: [{ label: 'Explore Impact Interviews', href: '/interviews' }],
  },
  {
    id: 'interview-equipment',
    question: 'What equipment do I need?',
    answer: 'A laptop or phone with a working camera, a quiet room, and a stable connection. If bandwidth is a problem, choose the written Q&A format on the form instead.',
    links: [{ label: 'Apply for an interview', href: '/interviews/apply' }],
  },
  {
    id: 'interview-response',
    question: 'When will I hear back?',
    answer: 'We review applications in batches roughly every two weeks. You will hear from us either way.',
    links: [{ label: 'Apply for an interview', href: '/interviews/apply' }],
  },
  {
    id: 'interview-past-cohorts',
    question: 'Can I apply if I was recognised years ago?',
    answer: 'Yes. Every cohort is eligible, and we are especially interested in what has happened since.',
    links: [{ label: 'Apply for an interview', href: '/interviews/apply' }],
  },
]

// Talent Discovery is subject to a release gate; availability varies.
export const employerFaqs: FaqItem[] = [
  {
    id: 'talent-opportunities',
    question: 'What can I share with Top100?',
    answer: 'When Talent Discovery is available, organisations can share a job, paid internship, scholarship or project. Tell us who can apply, where it takes place and what it pays or covers. You can also contact the partnership team.',
    links: [{ label: 'Partner with Top100', href: '/partnership' }],
  },
  {
    id: 'talent-introductions',
    question: 'Can I ask to meet someone I found?',
    answer: 'When Talent Discovery is available, if you see “Request an introduction” on a profile, tell us why you would like to meet the member. They can say yes or no.',
    links: [{ label: 'Partner with Top100', href: '/partnership' }],
  },
  {
    id: 'talent-profile-checks',
    question: 'Does Top100 check what’s on each profile?',
    answer: 'Members write about their own skills and work. If a detail has been checked, the profile says so. The organisation decides who to hire.',
    links: [{ label: 'Partner with Top100', href: '/partnership' }],
  },
  {
    id: 'talent-match-guarantee',
    question: 'Will Top100 always find someone for me?',
    answer: 'When Talent Discovery is available, we can put you in touch when there is a good fit and the member agrees. We may turn down requests we cannot check or that ask people for money or private details they do not need to share.',
    links: [{ label: 'Partner with Top100', href: '/partnership' }],
  },
]

export const faqGroups: FaqGroup[] = [
  {
    id: 'about-top100',
    title: 'About Top100',
    items: [
      {
        id: 'about-top100-introduction',
        question: 'What is Top100 Africa Future Leaders?',
        answer: 'Top100 Africa Future Leaders is a continental initiative dedicated to identifying, celebrating, and empowering Africa’s young leaders. We spotlight students and young people driving innovation, leadership, and social impact across Africa.',
        links: [{ label: 'Explore our work', href: '/what-we-do' }],
      },
      {
        id: 'about-top100-mission',
        question: 'What is the mission of Top100?',
        answer: 'Our mission is to build a generation of purpose-driven African leaders by connecting them with opportunities, mentorship, and exposure through our network, summits, and digital platforms.',
        links: [{ label: 'Explore our work', href: '/what-we-do' }],
      },
      {
        id: 'about-top100-founder',
        question: 'Who founded Top100 Africa Future Leaders?',
        answer: 'Top100 was founded by Nwosu Paul Light, a youth leader and innovator passionate about education, leadership, and technology in Africa.',
      },
      {
        id: 'about-top100-registration',
        question: 'Is Top100 a registered organization?',
        answer: 'Yes. Top100 is registered under the Elevate Youth Leaders Initiative in Lagos. Contact the team for registration or partnership details.',
        links: [{ label: 'Contact the partnership team', href: '/partnership' }],
      },
      {
        id: 'about-top100-work',
        question: 'What does Top100 do?',
        answer: 'We recognise young people for their work, bring them together to learn and connect, and support local communities helping children return to school through Project100.',
        links: [{ label: 'Explore our work', href: '/what-we-do' }],
      },
      {
        id: 'about-top100-geography',
        question: 'Where does Top100 work?',
        answer: 'Top100 connects young African leaders across the continent. Programmes, community activities, and opportunities can vary by location, so check the details of the one that interests you.',
        links: [{ label: 'Explore our programmes', href: '/initiatives' }],
      },
      {
        id: 'leadership-network',
        question: 'What is the Top100 Leadership Network?',
        answer: 'The Top100 Leadership Network connects awardees, student leaders, and emerging professionals for peer mentorship, collaboration, and access to leadership resources.',
        links: [{ label: 'Meet the awardees', href: '/awardees' }],
      },
    ],
  },
  {
    id: 'awards-and-applications',
    title: 'Awards and applications',
    items: [
      {
        id: 'general-awardee-eligibility',
        question: 'Who can apply to be part of Top100 Africa Future Leaders?',
        answer: 'African graduates and young professionals aged 18–35 who have demonstrated leadership, innovation, or social impact may apply. Check the application for the eligibility and availability of each intake.',
        links: [{ label: 'Awardee application information', href: '/apply' }],
      },
      ...applicationFaqs,
      {
        id: 'how-to-apply',
        question: 'How do I apply to be an awardee?',
        answer: 'Visit the application page to review the awardee route and follow its link to the application form. Intake dates and requirements can change, so check the form before applying.',
        links: [{ label: 'Explore the awardee application', href: '/apply' }],
      },
      {
        id: 'application-deadlines',
        question: 'When is the application deadline?',
        answer: 'Deadlines depend on the programme and intake. Check the relevant application or programme page for the latest dates, and contact the team if a deadline is not shown.',
        links: [{ label: 'Explore application routes', href: '/get-started' }],
      },
      {
        id: 'application-fees',
        question: 'Is there an application fee?',
        answer: 'Check the application instructions for the programme you are considering. If a fee is unclear, contact the team before paying. The physical award fee is separate from recognition already granted to an awardee.',
        links: [{ label: 'Contact the team', href: 'mailto:partnership@top100afl.com?subject=Application%20fee%20enquiry' }],
      },
    ],
  },
  {
    id: 'physical-awards',
    title: 'Physical awards and delivery',
    items: awardPaymentFaqs,
  },
  {
    id: 'summit-and-events',
    title: 'Summit and events',
    items: [
      {
        id: 'summit-introduction',
        question: 'What is the Africa Future Leaders Summit?',
        answer: 'The summit brings young leaders, innovators, and changemakers together for learning and connection. Programmes have included keynotes, leadership panels, workshops, and networking. The format and details can change by edition.',
        links: [{ label: 'Explore Top100 events', href: '/events' }],
      },
      {
        id: 'summit-speakers',
        question: 'Who are the speakers at the Summit?',
        answer: 'Speakers have included youth advocates, entrepreneurs, and other leaders sharing their experience. The lineup changes by edition, so check the relevant summit or event page.',
        links: [{ label: 'Explore Top100 events', href: '/events' }],
      },
      ...summitFaqs,
    ],
  },
  {
    id: 'project100',
    title: 'Project100 Scholarship',
    items: [
      {
        id: 'project100-introduction',
        question: 'What is the Project100 Scholarship Initiative?',
        answer: 'Project100 brings local groups together to help out-of-school children return to class. People can join a community, contribute, or refer a child for school support with consent.',
        links: [{ label: 'Explore Project100', href: '/initiatives/project100' }],
      },
      ...project100Faqs,
      {
        id: 'project100-referral',
        question: 'How can I refer a child for school support?',
        answer: 'In your Project100 community, choose “Submit a candidate”. Confirm permission from the school, organisation, parent or guardian before sharing a child’s details with the review team.',
        links: [{ label: 'Project100 scholarship details', href: '/initiatives/project100/scholarship' }],
      },
    ],
  },
  {
    id: 'impact-interviews',
    title: 'Impact Interviews',
    items: [
      {
        id: 'interview-eligibility',
        question: 'Who can apply for an Impact Interview?',
        answer: 'Top100 awardees from any cohort can apply to share their work, the turning points behind it, and what has happened since their recognition.',
        links: [{ label: 'Apply for an interview', href: '/interviews/apply' }],
      },
      ...interviewFaqs,
    ],
  },
  {
    id: 'partnerships-and-talent',
    title: 'Partnerships and talent',
    items: [
      {
        id: 'partner-with-top100',
        question: 'How can an organisation partner with Top100?',
        answer: 'Tell the partnership team what you would like to support or co-create. Partnerships can include programming, sponsorship, media, scholarships, or other support aligned with our work.',
        links: [{ label: 'Partner with Top100', href: '/partnership' }],
      },
      ...employerFaqs,
    ],
  },
  {
    id: 'get-involved-and-support',
    title: 'Get involved and get support',
    items: [
      {
        id: 'scholarship-opportunities',
        question: 'Where can I find scholarships and other opportunities?',
        answer: 'Explore the Opportunities Hub to learn about Top100’s work with Edutu and find a route to opportunities. Read each opportunity’s own eligibility, funding, application instructions, and deadlines before applying.',
        links: [
          { label: 'Explore the Opportunities Hub', href: '/initiatives/opportunities' },
          { label: 'Scholarship guidance', href: '/initiatives/opportunities/scholarships' },
        ],
      },
      {
        id: 'individual-education-support',
        question: 'How can someone seek education support through Project100?',
        answer: 'Project100 communities help children return to school by working towards local goals. A community member can refer a child with the appropriate permission. Support depends on the community’s goal and resources.',
        links: [{ label: 'Project100 scholarship details', href: '/initiatives/project100/scholarship' }],
      },
      {
        id: 'careers-and-community-roles',
        question: 'How can I work or volunteer with Top100?',
        answer: 'Visit the careers page for staff vacancies and community roles, including volunteering, ambassadorship, and mentorship. Availability and application requirements depend on the role.',
        links: [{ label: 'Explore careers and community roles', href: '/careers' }],
      },
      {
        id: 'contact-top100',
        question: 'How can I contact Top100?',
        answer: 'For general programme and partnership enquiries, contact the Top100 partnership team. For help with a physical award payment, contact the award team.',
        links: [
          { label: 'Contact the partnership team', href: 'mailto:partnership@top100afl.com' },
          { label: 'Contact the award team', href: 'mailto:nigeriatop100@gmail.com?subject=Award%20payment%20help' },
        ],
      },
      {
        id: 'privacy-and-data',
        question: 'How does Top100 use my personal information?',
        answer: 'The Privacy & Data Policy explains what information is collected for applications, accounts, contact messages, and newsletters, how it is used, and how to request access, correction, or deletion.',
        links: [{ label: 'Read the Privacy & Data Policy', href: '/legal/privacy' }],
      },
    ],
  },
]
