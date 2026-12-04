import { youtubeThumbnail } from './mappers'

export const impactSeriesRecordings = [
  {
    id: '41hmjQYnL5U',
    title: 'The Uncomfortable Truth About Winning Elite Scholarships',
    author: 'Success Ndubuisi Okafor',
    awardeeHref: '/awardees/ndubuisi-success-ifeanyichukwu',
  },
  {
    id: 'qQPn5qTg9TU',
    title: 'From Self-Leadership to Societal Impact',
    author: 'Goodness Ajamu',
    awardeeHref: '/awardees/goodness-ajamu',
  },
  {
    id: 'EWz_ooX-x7s',
    title: 'How to Build a Roadmap for Career Success',
    author: 'Lilian Onofiok',
    awardeeHref: '/awardees/onofiok-lillian-okpo',
  },
].map(recording => ({
  ...recording,
  href: `https://youtu.be/${recording.id}`,
  image: youtubeThumbnail(recording.id),
}))
