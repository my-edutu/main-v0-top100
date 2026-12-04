export type CommunityReminderMessage = {
  subject: string
  html: string
  text: string
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function buildCommunityReminder(input: {
  recipientName: string
  groupId: string
  groupName: string
  senderName: string
  siteUrl: string
}): CommunityReminderMessage {
  const firstName = input.recipientName.trim().split(/\s+/)[0] || 'there'
  const groupName = input.groupName.replace(/\s+/g, ' ').trim() || 'your local impact group'
  const senderName = input.senderName.replace(/\s+/g, ' ').trim() || 'A member of your community'
  const dashboardUrl = `${input.siteUrl.replace(/\/$/, '')}/dashboard/me/project100-scholarship/groups/${encodeURIComponent(input.groupId)}`
  const subject = `${senderName} sent a Project100 reminder for ${groupName}`
  const text = [
    `Hi ${firstName},`,
    '',
    `${senderName} sent you a reminder to support the ${groupName} on Project100.`,
    'Project100 brings Top100 members together to help children move from the street back to school, starting with local communities. This year, our shared vision is to help 1,000 children.',
    '',
    `See your community goal and contribute when you’re ready: ${dashboardUrl}`,
    '',
    'You can manage Project100 community reminders on your Project100 community page.',
  ].join('\n')
  const html = `
    <div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#171412;line-height:1.6">
      <p>Hi ${escapeHtml(firstName)},</p>
      <p><strong>${escapeHtml(senderName)}</strong> sent you a reminder to support the <strong>${escapeHtml(groupName)}</strong> on Project100.</p>
      <p>Project100 brings Top100 members together to help children move from the street back to school, starting with local communities. This year, our shared vision is to help 1,000 children.</p>
      <p><a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;background:#ffdf45;color:#211c03;padding:12px 20px;border-radius:12px;text-decoration:none;font-weight:600">Open Project100</a></p>
      <p style="color:#666;font-size:14px">You can manage Project100 community reminders on your Project100 community page.</p>
    </div>
  `.trim()
  return { subject, html, text }
}

export function buildCommunityAnnouncement(input: {
  recipientName: string
  groupId: string
  groupName: string
  siteUrl: string
  subject: string
  message: string
}): CommunityReminderMessage {
  const firstName = input.recipientName.trim().split(/\s+/)[0] || 'there'
  const url = `${input.siteUrl.replace(/\/$/, '')}/dashboard/me/project100-scholarship/groups/${encodeURIComponent(input.groupId)}/reminders`
  const text = [
    `Hi ${firstName},`, '', input.message, '', `Project100 Scholarship · ${input.groupName}`,
    `Open community updates or manage email preferences: ${url}`,
  ].join('\n')
  const paragraphs = input.message.split(/\n\s*\n/).map(paragraph => `<p>${escapeHtml(paragraph).replace(/\r?\n/g, '<br>')}</p>`).join('')
  const html = `<div lang="en" style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#171412;line-height:1.6">
    <p>Hi ${escapeHtml(firstName)},</p>${paragraphs}
    <p>Project100 Scholarship · ${escapeHtml(input.groupName)}</p>
    <p><a href="${escapeHtml(url)}">Open community updates or manage email preferences</a></p>
  </div>`
  return { subject: input.subject, text, html }
}

export function buildCommunityWelcome(input: {
  recipientName: string; groupId: string; groupName: string; siteUrl: string
}): CommunityReminderMessage {
  const url = new URL('/dashboard/me/project100-scholarship/groups/' + encodeURIComponent(input.groupId) + '/community', input.siteUrl).href
  const subject = 'Welcome to ' + input.groupName.replace(/[\r\n]+/g, ' ')
  const paragraphs = [
    'Hi ' + (input.recipientName.trim().split(/\s+/)[0] || 'there') + ',',
    'You’re now part of ' + input.groupName + ' on Project100.',
    'Start with one person in your local community who needs help getting to school. Ask the family or school what would help most. You can sponsor school fees, buy books or contribute with your team.',
    'Invite someone to join you. You can also post about the work on your impact profile. Ask permission before sharing a story and keep children’s names, photos and school details private.',
  ]
  return {
    subject,
    text: [...paragraphs, 'Open your community: ' + url].join('\n\n'),
    html: paragraphs.map(line => '<p>' + escapeHtml(line) + '</p>').join('') + '<p><a href="' + escapeHtml(url) + '">Open your community</a></p>',
  }
}
