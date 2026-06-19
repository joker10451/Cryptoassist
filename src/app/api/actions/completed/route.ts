import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

const DEFAULT_USER_ID = '00000000-0000-0000-0000-000000000001'

// GET /api/actions/completed — получить список выполненных действий
export async function GET(req: NextRequest) {
  try {
    const { data, error } = await supabase
      .from('completed_actions')
      .select('action_id')
      .eq('user_id', DEFAULT_USER_ID)

    if (error) {
      // Таблица ещё не существует — возвращаем пустой список
      if (error.code === '42P01' || error.message?.includes('does not exist')) {
        return NextResponse.json([])
      }
      throw error
    }

    return NextResponse.json(data?.map(d => d.action_id) || [])
  } catch (error) {
    console.error('GET completed_actions error:', error)
    return NextResponse.json([])
  }
}

// POST /api/actions/completed — отметить действие как выполненное
export async function POST(req: NextRequest) {
  try {
    const { actionId } = await req.json()
    if (!actionId) {
      return NextResponse.json({ error: 'actionId required' }, { status: 400 })
    }

    const { error } = await supabase
      .from('completed_actions')
      .upsert({ user_id: DEFAULT_USER_ID, action_id: actionId }, { onConflict: 'user_id,action_id' })

    if (error) {
      if (error.code === '42P01' || error.message?.includes('does not exist')) {
        return NextResponse.json({ success: true, note: 'table not created yet' })
      }
      throw error
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('POST completed_actions error:', error)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}

// DELETE /api/actions/completed — отменить выполнение
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const actionId = searchParams.get('actionId')
    if (!actionId) {
      return NextResponse.json({ error: 'actionId required' }, { status: 400 })
    }

    const { error } = await supabase
      .from('completed_actions')
      .delete()
      .eq('user_id', DEFAULT_USER_ID)
      .eq('action_id', actionId)

    if (error) {
      if (error.code === '42P01' || error.message?.includes('does not exist')) {
        return NextResponse.json({ success: true })
      }
      throw error
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE completed_actions error:', error)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
