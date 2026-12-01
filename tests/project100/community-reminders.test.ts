import { describe, expect, it } from 'vitest'

import { buildCommunityReminder } from '@/lib/project100/impact/reminders'

describe('Project100 community reminders', () => {
  it('builds a fixed-copy reminder without exposing member email addresses', () => {
    const message = buildCommunityReminder({
      recipientName: 'Amara Okafor',
      groupId: '11111111-1111-4111-8111-111111111111',
      groupName: 'Lagos impact group',
      senderName: 'Ada Lovelace',
      siteUrl: 'https://top100afl.com',
    })

    expect(message.subject).toContain('Lagos impact group')
    expect(message.text).toContain('Ada Lovelace')
    expect(message.text).toContain('1,000 children')
    expect(message.text).not.toContain('@')
    expect(message.html).toContain('/dashboard/me/project100-scholarship/groups/11111111-1111-4111-8111-111111111111')
  })
})
