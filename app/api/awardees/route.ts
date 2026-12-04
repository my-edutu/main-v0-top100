import { getAwardeeOnboardingStatus } from '@/lib/admin/awardee-onboarding';
// app/api/awardees/route.ts
import { NextRequest } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';

import { randomUUID } from 'crypto';

import { publicAwardeeQuery } from '@/lib/awardees/public-query';
import { requireAdmin } from '@/lib/api/require-admin';
import { PHOTO_PRESET, processUpload } from '@/lib/image-processing';
import { uploadMedia } from '@/lib/media/storage';
import { createClient, createAdminClient } from '@/lib/supabase/server';

const AWARDEE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const AWARDEE_IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const AWARDEE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

type AwardeeRecord = {
  id: string;
  profile_id?: string | null;
  name?: string | null;
  country?: string | null;
  course?: string | null;
  bio?: string | null;
  email?: string | null;
  image_url?: string | null;
  slug?: string | null;
};

const syncProfileFromAwardee = async (supabase: Awaited<ReturnType<typeof createClient>>, awardeeId: string) => {
  const { data: awardee } = await supabase
    .from('awardees')
    .select('id, profile_id, name, country, course, bio, email, image_url, slug')
    .eq('id', awardeeId)
    .maybeSingle<AwardeeRecord>();

  if (!awardee?.profile_id) {
    return;
  }

  await supabase
    .from('profiles')
    .update({
      full_name: awardee.name ?? undefined,
      location: awardee.country ?? undefined,
      field_of_study: awardee.course ?? undefined,
      bio: awardee.bio ?? undefined,
      email: awardee.email ?? undefined,
      avatar_url: awardee.image_url ?? undefined,
      slug: awardee.slug ?? undefined,
      metadata: {},
    })
    .eq('id', awardee.profile_id);
};

export async function GET(request: NextRequest) {
  try {
    if (request.nextUrl.searchParams.get('scope') !== 'admin') {
      const db = await createClient();
      const { data, error } = await publicAwardeeQuery(db)
        .order('updated_at', { ascending: false, nullsFirst: false })
        .order('awardee_id');
      if (error) throw error;
      return Response.json(data);
    }

    const adminCheck = await requireAdmin(request);
    if ('error' in adminCheck) return adminCheck.error;
    const supabase = createAdminClient();
    const pageSize = 1000;
    const allAwardees: unknown[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from('awardees')
        .select('*')
        .order('updated_at', { ascending: false, nullsFirst: false })
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (error) {
        console.error('Error fetching awardees:', error);
        return Response.json({
          success: false,
          message: 'Failed to fetch awardees',
        }, { status: 503 });
      }

      allAwardees.push(...(data ?? []));
      if ((data ?? []).length < pageSize) break;
    }

    const profiles = new Map<string, Record<string, unknown>>();
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase.from('profiles').select('*')
        .order('id').range(offset, offset + 499);
      if (error) return Response.json({ message: 'Could not load profile activation status.' }, { status: 500 });
      for (const profile of data ?? []) profiles.set(profile.id, profile);
      if ((data ?? []).length < 500) break;
    }
    return Response.json(allAwardees.map((value) => {
      const awardee = value as Record<string, unknown>;
      const profile = profiles.get(String(awardee.profile_id ?? ''));
      return { ...awardee, onboarding_status: getAwardeeOnboardingStatus(profile) };
    }));
  } catch (error) {
    console.error('Error in awardees GET:', error);
    return Response.json({ message: 'Failed to fetch awardees.' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireAdmin(request);
  if ('error' in adminCheck) {
    return adminCheck.error;
  }

  try {
    let body;
    const contentType = request.headers.get('content-type');

    if (contentType && contentType.includes('multipart/form-data')) {
      // Handle file upload via FormData
      const formData = await request.formData();

      body = {
        name: formData.get('name') as string,
        email: formData.get('email') as string,
        country: formData.get('country') as string,
        cgpa: formData.get('cgpa') as string,
        course: formData.get('course') as string,
        bio: formData.get('bio') as string,
        year: formData.get('year') ? parseInt(formData.get('year') as string) : 2024,
        image: formData.get('image') as File | null,
        slug: formData.get('slug') as string,
      };

      // Validate required fields
      if (!body.name) {
        return Response.json({
          success: false,
          message: 'Name is required'
        }, { status: 400 });
      }

      // If there's an image file, upload it to Supabase storage
      let imageUrl = null;
      if (body.image && body.image.size > 0) {
        if (!AWARDEE_IMAGE_TYPES.includes(body.image.type)) {
          return Response.json({
            success: false,
            message: 'Invalid image type. Please upload JPG, PNG, WebP, or GIF.'
          }, { status: 400 });
        }

        if (body.image.size > AWARDEE_IMAGE_MAX_BYTES) {
          return Response.json({
            success: false,
            message: 'Image too large. Maximum size is 5MB.'
          }, { status: 400 });
        }

        // The extension is derived from the validated MIME type; the client's
        // filename must never reach a storage path.
        const processed = await processUpload(
          await body.image.arrayBuffer(),
          PHOTO_PRESET,
          body.image.type,
        );
        const extension = processed.extension || AWARDEE_IMAGE_EXTENSIONS[body.image.type];
        const fileName = `${Date.now()}-${randomUUID()}.${extension}`;

        try {
          const uploaded = await uploadMedia({
            bucket: 'awardees',
            path: fileName,
            body: processed.data,
            contentType: processed.contentType,
            cacheControl: String(60 * 60 * 24 * 365),
            upsert: false,
          });

          imageUrl = uploaded.publicUrl;
        } catch (storageError) {
          console.error('Unexpected error during image upload:', storageError);
          return Response.json({
            success: false,
            message: 'Failed to upload the image. The awardee was not created.'
          }, { status: 500 });
        }
      }

      const supabase = createAdminClient(); // Use service role for admin operations

      // Check if an awardee with the same slug already exists
      const { data: existingAwardee } = await supabase
        .from('awardees')
        .select('id')
        .eq('slug', body.slug)
        .single();

      if (existingAwardee) {
        return Response.json({
          success: false,
          message: 'An awardee with this name already exists'
        }, { status: 409 }); // 409 Conflict
      }

      const { data, error } = await supabase
        .from('awardees')
        .insert([{
          name: body.name,
          email: body.email || null,
          country: body.country || null,
          cgpa: body.cgpa || null,
          course: body.course || null,
          bio: body.bio || null,
          year: body.year || 2024,
          image_url: imageUrl,
          slug: body.slug
        }])
        .select()
        .single();

      if (!error && data) {
        await syncProfileFromAwardee(supabase, data.id);
      }

      if (error) {
        console.error('Error adding awardee:', error);
        // Check if the error is related to a unique constraint violation
        if (error.code === '23505') { // PostgreSQL unique violation code
          return Response.json({
            success: false,
            message: 'An awardee with this information already exists'
          }, { status: 409 });
        }
        return Response.json({
          success: false,
          message: 'Failed to add awardee',
          error: error.message
        }, { status: 500 });
      }

      // Revalidate pages that display awardee data
      revalidatePath('/');
      revalidatePath('/awardees');
      revalidateTag('awardees', { expire: 0 });

      return Response.json({
        success: true,
        message: 'Awardee added successfully',
        awardee: data
      });
    } else {
      // Handle JSON request (for requests without files)
      body = await request.json();

      // Validate required fields
      if (!body.name) {
        return Response.json({
          success: false,
          message: 'Name is required'
        }, { status: 400 });
      }

      const supabase = createAdminClient(); // Use service role for admin operations

      // Check if an awardee with the same slug already exists
      const { data: existingAwardee } = await supabase
        .from('awardees')
        .select('id')
        .eq('slug', generateSlug(body.name))
        .single();

      if (existingAwardee) {
        return Response.json({
          success: false,
          message: 'An awardee with this name already exists'
        }, { status: 409 }); // 409 Conflict
      }

      const { data, error } = await supabase
        .from('awardees')
        .insert([{
          name: body.name,
          email: body.email || null,
          country: body.country || null,
          cgpa: body.cgpa || null,
          course: body.course || null,
          bio: body.bio || null,
          year: body.year || 2024,
          image_url: body.image_url || null,
          slug: generateSlug(body.name)
        }])
        .select()
        .single();

      if (error) {
        console.error('Error adding awardee:', error);
        // Check if the error is related to a unique constraint violation
        if (error.code === '23505') { // PostgreSQL unique violation code
          return Response.json({
            success: false,
            message: 'An awardee with this information already exists'
          }, { status: 409 });
        }
        return Response.json({
          success: false,
          message: 'Failed to add awardee',
          error: error.message
        }, { status: 500 });
      }

      // Revalidate pages that display awardee data
      revalidatePath('/');
      revalidatePath('/awardees');
      revalidateTag('awardees', { expire: 0 });

      return Response.json({
        success: true,
        message: 'Awardee added successfully',
        awardee: data
      });
    }
  } catch (error) {
    console.error('Error in awardees POST:', error);
    return Response.json({
      success: false,
      message: 'Failed to add awardee',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  console.log('[PUT /api/awardees] Request received');

  const adminCheck = await requireAdmin(request);
  if ('error' in adminCheck) {
    console.log('[PUT /api/awardees] Admin check failed, returning error');
    return adminCheck.error;
  }

  console.log('[PUT /api/awardees] Admin check passed');

  try {
    const body = await request.json();
    const ids = Array.from(new Set<string>(
      (Array.isArray(body.ids) ? body.ids : body.id ? [body.id] : [])
        .filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0),
    ));
    console.log('[PUT /api/awardees] Request body:', { count: ids.length, fields: Object.keys(body) });

    if (ids.length === 0) {
      return Response.json({
        success: false,
        message: 'Awardee ID is required'
      }, { status: 400 });
    }

    // Use admin client to completely bypass RLS
    const supabase = createAdminClient();

    const updateData: any = {};

    if (body.name !== undefined) updateData.name = body.name;
    if (body.email !== undefined) updateData.email = body.email || null;
    if (body.country !== undefined) updateData.country = body.country || null;
    if (body.cgpa !== undefined) updateData.cgpa = body.cgpa || null;
    if (body.course !== undefined) updateData.course = body.course || null;
    if (body.bio !== undefined) updateData.bio = body.bio || null;
    if (body.year !== undefined) updateData.year = body.year || 2024;
    if (body.image_url !== undefined) updateData.image_url = body.image_url || null;
    if (body.slug !== undefined) updateData.slug = body.slug || (body.name ? generateSlug(body.name) : undefined);
    if (body.is_public !== undefined) updateData.is_public = body.is_public;
    if (body.avatar_url !== undefined) updateData.avatar_url = body.avatar_url || null;
    if (body.tagline !== undefined) updateData.tagline = body.tagline || null;
    if (body.headline !== undefined) updateData.headline = body.headline || null;
    if (body.social_links !== undefined) updateData.social_links = body.social_links || {};
    if (body.achievements !== undefined) updateData.achievements = body.achievements || [];
    if (body.interests !== undefined) updateData.interests = body.interests || [];
    if (body.featured !== undefined) updateData.featured = body.featured;
    if (body.linkedin_post_url !== undefined) updateData.linkedin_post_url = body.linkedin_post_url || null;

    console.log('[PUT /api/awardees] Update data:', updateData);

    // Keep PostgREST URLs below the gateway request-line limit.
    const batches: string[][] = [];
    for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
    const existing: { id: string }[] = [];
    let checkError = null;
    for (const batch of batches) {
      const result = await supabase.from('awardees').select('id').in('id', batch);
      if (result.error) { checkError = result.error; break; }
      existing.push(...(result.data ?? []));
    }

    if (checkError) {
      console.error('[PUT /api/awardees] Error checking awardee existence:', checkError);
      return Response.json({
        success: false,
        message: 'Failed to check awardee existence',
        error: checkError.message,
        details: checkError
      }, { status: 500 });
    }

    if (!existing || existing.length !== ids.length) {
      console.error('[PUT /api/awardees] Awardee not found:', ids);
      return Response.json({
        success: false,
        message: 'Awardee not found',
        error: `No awardee found with id: ${ids.join(', ')}`
      }, { status: 404 });
    }

    // Perform the update with admin client (bypasses RLS)
    const updateResult: AwardeeRecord[] = [];
    let updateError = null;
    for (const batch of batches) {
      const result = await supabase.from('awardees').update(updateData).in('id', batch).select();
      if (result.error) { updateError = result.error; break; }
      updateResult.push(...(result.data ?? []));
    }

    console.log('[PUT /api/awardees] Update result:', { count: updateResult.length, error: updateError });

    if (updateError) {
      console.error('[PUT /api/awardees] Database error updating awardee:', updateError);
      return Response.json({
        success: false,
        message: updateResult.length ? 'Some awardees were updated. Retry to finish the remaining updates.' : 'Failed to update awardee',
        updatedIds: updateResult.map(awardee => awardee.id),
        error: updateError.message,
        details: updateError
      }, { status: 500 });
    }

    // updateResult contains the updated awardee
    const updatedAwardee = updateResult;

    // Sync to profile if needed
    if (updatedAwardee?.length === 1) {
      await syncProfileFromAwardee(supabase, updatedAwardee[0].id);
    }

    // Revalidate pages that display awardee data
    revalidatePath('/');
    revalidatePath('/awardees');
    revalidateTag('awardees', { expire: 0 });
    updatedAwardee?.forEach((awardee: AwardeeRecord) => {
      if (awardee.slug) revalidatePath(`/awardees/${awardee.slug}`);
    });

    return Response.json({
      success: true,
      message: 'Awardee updated successfully',
      awardee: updatedAwardee?.length === 1 ? updatedAwardee[0] : undefined,
      awardees: updatedAwardee,
    });
  } catch (error) {
    console.error('Error in awardees PUT:', error);
    return Response.json({
      success: false,
      message: 'Failed to update awardee',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const adminCheck = await requireAdmin(request);
  if ('error' in adminCheck) {
    return adminCheck.error;
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return Response.json({
        success: false,
        message: 'Awardee ID is required'
      }, { status: 400 });
    }

    const supabase = createAdminClient(); // Use service role for admin operations

    const { error } = await supabase
      .from('awardees')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting awardee:', error);
      return Response.json({
        success: false,
        message: 'Failed to delete awardee',
        error: error.message
      }, { status: 500 });
    }

    // Revalidate pages that display awardee data
    revalidatePath('/');
    revalidatePath('/awardees');
    revalidateTag('awardees', { expire: 0 });

    return Response.json({
      success: true,
      message: 'Awardee deleted successfully'
    });
  } catch (error) {
    console.error('Error in awardees DELETE:', error);
    return Response.json({
      success: false,
      message: 'Failed to delete awardee',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

// Helper function to generate slug
function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}
