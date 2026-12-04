// app/api/awardees/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/api/require-admin'
import { publicAwardeeQuery } from '@/lib/awardees/public-query'

type AwardeeRouteContext = {
  params: Promise<{ id: string }>
}

export async function GET(
  request: NextRequest,
  { params }: AwardeeRouteContext
) {
  try {
    const { id } = await params
    const { searchParams } = new URL(request.url)
    const adminMode = searchParams.get('admin') === 'true'

    if (!adminMode) {
      const db = await createClient()
      const { data, error } = await publicAwardeeQuery(db).eq('awardee_id', id).maybeSingle()
      if (error) throw error
      return data
        ? NextResponse.json(data)
        : NextResponse.json({ message: 'Awardee not found' }, { status: 404 })
    }

    const adminCheck = await requireAdmin(request)
    if ('error' in adminCheck) return adminCheck.error
    const supabase = createAdminClient()

    const { data, error } = await supabase
      .from('awardees')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (error) {
      console.error('Error fetching awardee:', error)
      return NextResponse.json(
        { message: 'Failed to fetch awardee' },
        { status: 500 }
      )
    }

    if (!data) {
      return NextResponse.json(
        { message: 'Awardee not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(data)
  } catch (error) {
    console.error('Error in awardees GET:', error)
    return NextResponse.json(
      { message: 'Failed to fetch awardee' },
      { status: 500 }
    )
  }
}

// PATCH - Update specific fields of an awardee (for toggling featured, visibility, etc.)
export async function PATCH(
  request: NextRequest,
  { params }: AwardeeRouteContext
) {
  const adminCheck = await requireAdmin(request)
  if ('error' in adminCheck) {
    return adminCheck.error
  }

  try {
    const { id } = await params
    const body = await request.json()

    const supabase = await createClient(true) // Use service role

    const updates: Record<string, unknown> = {}

    // Allow updating featured status
    if (typeof body.featured === 'boolean') {
      updates.featured = body.featured
    }

    // Allow updating is_public status
    if (typeof body.is_public === 'boolean') {
      updates.is_public = body.is_public
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { message: 'No valid fields provided for update' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase
      .from('awardees')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Error updating awardee:', error)
      return NextResponse.json(
        { message: 'Failed to update awardee' },
        { status: 500 }
      )
    }

    revalidatePath('/awardees')
    revalidatePath(`/awardees/${id}`)
    revalidateTag('awardees')

    return NextResponse.json(data)
  } catch (error) {
    console.error('Error in awardees PATCH:', error)
    return NextResponse.json(
      { message: 'Failed to update awardee' },
      { status: 500 }
    )
  }
}
