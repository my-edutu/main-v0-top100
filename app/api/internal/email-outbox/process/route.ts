import { sendDonationReceipt } from "@/lib/project100/impact/donation-receipt"
import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { buildDmNotification, shouldNotify } from '@/lib/email/dm-notification'
import { sendTransactionalEmail } from '@/lib/email/send'
import { buildCommunityAnnouncement, buildCommunityReminder, buildCommunityWelcome } from '@/lib/project100/impact/reminders'

export const runtime = 'nodejs'
export const maxDuration = 60

type OutboxJob = {
  id: string
  kind: 'project100_donation_receipt' | 'welcome' | 'direct_message' | 'project100_community_reminder' | 'project100_group_welcome' | 'project100_withdrawal_vote' | 'project100_withdrawal_ready'
  recipient_id: string
  conversation_id: string | null
  sender_name: string
  metadata: Record<string, unknown> | null
}

function authorized(request: NextRequest) {
  const secret = process.env.EMAIL_OUTBOX_WORKER_SECRET
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  if (!secret || !supplied || secret.length !== supplied.length) return false
  return timingSafeEqual(Buffer.from(secret), Buffer.from(supplied))
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

async function finish(db: ReturnType<typeof createAdminClient>, jobId: string, success: boolean, error?: string) {
  const { error: finishError } = await db.rpc('finish_member_email_outbox', {
    p_id: jobId,
    p_success: success,
    p_error: error ?? null,
  })
  if (finishError) throw new Error(`Could not finish email job: ${finishError.message}`)
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ message: 'Unauthorized.' }, { status: 401 })

  const db = createAdminClient()
  const { data, error } = await db.rpc('claim_member_email_outbox', { p_limit: 25, p_group_welcome: true, p_receipts: true })
  if (error) {
    console.error('[email-outbox] could not claim jobs', error)
    return NextResponse.json({ message: 'Email queue is unavailable.' }, { status: 503 })
  }

  const jobs = (data ?? []) as OutboxJob[]
  let sent = 0
  let deferred = 0
  for (const job of jobs) {
    try {
      if (job.kind === 'project100_donation_receipt') {
        const contributionId = job.metadata?.contributionId
        if (typeof contributionId !== 'string') throw new Error('Missing donation reference.')
        const delivered = await sendDonationReceipt(db, job.recipient_id, contributionId, job.id)
        await finish(db, job.id, true)
        if (delivered) sent++
        else deferred++
        continue
      }
      const { data: recipient, error: recipientError } = await db
        .from('profiles')
        .select('email,full_name,notification_prefs,membership_status,role')
        .eq('id', job.recipient_id)
        .maybeSingle()
      if (recipientError) throw new Error(`Could not load recipient: ${recipientError.message}`)

      const prefs = (recipient?.notification_prefs ?? {}) as Record<string, unknown>
      let guestEmail: string | undefined
      const welcome = job.kind === 'project100_group_welcome'
      const voteMail = job.kind === 'project100_withdrawal_vote'
      const staffMail = job.kind === 'project100_withdrawal_ready'
      const communityMail = welcome || job.kind === 'project100_community_reminder'
      if ((communityMail || voteMail) && recipient?.role === 'guest' &&
        recipient.membership_status === 'pending' && (welcome || voteMail || prefs.project100CommunityReminders === true)) {
        const { data: guest, error: guestError } = await db.from('project100_guest_accounts')
          .select('email').eq('profile_id', job.recipient_id).is('revoked_at', null).maybeSingle()
        if (guestError) throw new Error('Could not check Project100 guest email.')
        guestEmail = guest?.email
      }
      const email = (communityMail || voteMail) && recipient?.role === 'guest' ? guestEmail : recipient?.email
      if (!email || (staffMail && !['admin','superadmin'].includes(recipient?.role)) || ((voteMail || welcome) && !guestEmail && recipient?.membership_status !== 'approved' && !['admin','superadmin'].includes(recipient?.role)) || (job.kind === 'direct_message' && prefs.messageAlerts === false) ||
        (job.kind === 'project100_community_reminder' &&
          (prefs.project100CommunityReminders !== true || (!guestEmail && recipient?.membership_status !== 'approved')))) {
        await finish(db, job.id, true)
        deferred += 1
        continue
      }

      let message: { subject: string; html: string; text: string }
      if (job.kind === 'direct_message') {
        if (!job.conversation_id) throw new Error('Direct-message email is missing its conversation.')
        const { data: conversation, error: conversationError } = await db
          .from('dm_conversations')
          .select('last_notified_at')
          .eq('id', job.conversation_id)
          .maybeSingle()
        if (conversationError) throw new Error(`Could not load conversation: ${conversationError.message}`)
        if (!shouldNotify(conversation?.last_notified_at ?? null)) {
          await finish(db, job.id, true)
          deferred += 1
          continue
        }
        message = buildDmNotification({
          recipientName: recipient?.full_name ?? 'there',
          senderName: job.sender_name,
          siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'https://top100afl.com',
        })
      } else if (voteMail || staffMail) {
        const {groupId,withdrawalId}=job.metadata ?? {};
        if (typeof groupId !== 'string' || typeof withdrawalId !== 'string') throw new Error('Missing withdrawal reference.');
        const record=await db.from('project100_withdrawals').select('status').eq('id',withdrawalId).eq('group_id',groupId).maybeSingle();
        if(record.error) throw new Error('Could not check withdrawal status.');
        let relevant=record.data?.status===(voteMail?'voting':'authorized');
        if(relevant && voteMail){
          const voter=await db.from('project100_withdrawal_voters').select('approved').eq('request_id',withdrawalId).eq('donor_id',job.recipient_id).maybeSingle();
          if(voter.error) throw new Error('Could not check donor eligibility.');
          relevant=!!voter.data && voter.data.approved===null;
        }
        if(!relevant){await finish(db,job.id,true);deferred++;continue;}
        const path=voteMail ? '/dashboard/me/project100-scholarship/groups/'+groupId+'/support' : '/admin/project100-scholarship/communities/'+groupId+'?task=withdrawals';
        const url=new URL(path,process.env.NEXT_PUBLIC_SITE_URL ?? 'https://top100afl.com').href;
        const subject=voteMail ? 'Your Project100 community needs your withdrawal vote' : 'Project100 donors approved a withdrawal for Bachs payment';
        const body=voteMail ? 'Sign in to review the group head’s requested amount, purpose and receiving account. Each donor gets one vote. Payment requires approval from at least 70% of all eligible donors.'
          : 'The donor threshold has been met. Open Withdrawals, claim the payment, and credit the approved receiving account manually through Bachs. Record the completed transfer reference.';
        message={subject,text:body+'\n\n'+url,html:'<p>'+escapeHtml(body)+'</p><p><a href="'+escapeHtml(url)+'">Review withdrawal</a></p>'};
      } else if (communityMail) {
        const groupId = typeof job.metadata?.groupId === 'string' ? job.metadata.groupId : null
        const { data: membership, error: membershipError } = groupId
          ? await db.from('project100_support_memberships')
            .select('project100_support_groups!inner(name,active)')
            .eq('member_id', job.recipient_id)
            .eq('group_id', groupId)
            .eq('project100_support_groups.active', true)
            .maybeSingle()
          : { data: null, error: null }
        if (membershipError) throw new Error('Could not check Project100 reminder eligibility.')
        const group = membership?.project100_support_groups as { name: string } | undefined
        if (!groupId || !group) {
          await finish(db, job.id, true)
          deferred += 1
          continue
        }
        const context = {
          recipientName: recipient?.full_name ?? 'there',
          groupId,
          groupName: group.name,
          siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'https://top100afl.com',
        }
        if (welcome) {
          message = buildCommunityWelcome(context)
        } else if (job.metadata?.announcementId) {
          const { subject, message: body } = job.metadata
          if (typeof subject !== 'string' || typeof body !== 'string') throw new Error('Project100 announcement content is missing.')
          message = buildCommunityAnnouncement({ ...context, subject, message: body })
        } else {
          message = buildCommunityReminder({ ...context, senderName: job.sender_name })
        }
      } else {
        const firstName = (recipient?.full_name ?? '').trim().split(/\s+/)[0] || 'there'
        const dashboardUrl = `${(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://top100afl.com').replace(/\/$/, '')}/dashboard`
        message = {
          subject: 'Welcome to Africa Future Leaders',
          text: `Hi ${firstName},\n\nWelcome to the Africa Future Leaders awardee community. Your dashboard is ready: ${dashboardUrl}`,
          html: `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#171412;line-height:1.6"><p>Hi ${escapeHtml(firstName)},</p><p>Welcome to the Africa Future Leaders awardee community. Your dashboard is ready whenever you are.</p><p><a href="${dashboardUrl}">Open your dashboard</a></p></div>`,
        }
      }

      const result = await sendTransactionalEmail({
        to: email,
        toName: recipient?.full_name ?? undefined,
        ...message,
        idempotencyKey: job.id,
      })
      if (!result.ok) throw new Error(result.reason ?? 'Email provider rejected the message.')

      if (job.kind === 'direct_message' && job.conversation_id) {
        const { error: stampError } = await db
          .from('dm_conversations')
          .update({ last_notified_at: new Date().toISOString() })
          .eq('id', job.conversation_id)
        if (stampError) console.error('[email-outbox] sent DM notice but could not stamp its window', stampError)
      }
      await finish(db, job.id, true)
      sent += 1
    } catch (jobError) {
      const reason = jobError instanceof Error ? jobError.message : 'Unknown email delivery error'
      console.error('[email-outbox] delivery failed', { jobId: job.id, reason })
      try {
        await finish(db, job.id, false, reason)
      } catch (finishError) {
        console.error('[email-outbox] could not persist retry state', { jobId: job.id, finishError })
      }
    }
  }

  return NextResponse.json({ claimed: jobs.length, sent, deferred })
}
