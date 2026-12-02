import { loadEnvConfig } from '@next/env'
import { evaluateProductionReadiness, evaluateProject100Readiness } from '../lib/production-readiness'

loadEnvConfig(process.cwd())

const requireAwards = process.argv.includes('--require-awards')
const requireMagazine = process.argv.includes('--require-magazine')
const requirePortfolioImages = process.argv.includes('--require-portfolio-images')
const project100 = process.argv.includes('--require-project100')
const result = project100 ? evaluateProject100Readiness(process.env) : evaluateProductionReadiness(process.env, { requireAwards, requireMagazine, requirePortfolioImages })

if (result.ready) {
  console.log(
    project100 ? 'Project100 referral mail and payment configuration passed.' : requireAwards || requireMagazine
      ? 'Production configuration is ready for the requested launch scope.'
      : 'Production configuration is ready for the controlled member launch scope.',
  )
  process.exit(0)
}

console.error('Production configuration is not ready:')
for (const issue of result.issues) {
  console.error(`- ${issue.key}: ${issue.message}`)
}
console.error('No secret values were printed.')
process.exit(1)
