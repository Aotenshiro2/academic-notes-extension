import { test } from 'node:test'
import assert from 'node:assert/strict'
import { srcImage } from '../src/lib/src-image.ts'

test('adresse seule et data URL restent telles quelles', () => {
  assert.equal(srcImage('data:image/jpeg;base64,AAA'), 'data:image/jpeg;base64,AAA')
  assert.equal(srcImage('https://x.supabase.co/a.jpg'), 'https://x.supabase.co/a.jpg')
})

test('HTML du Journal : on garde l adresse de l image', () => {
  assert.equal(
    srcImage('<p><img src="https://x.supabase.co/a.jpg?t=1&amp;u=2" alt="Capture" style="max-width:100%"></p>'),
    'https://x.supabase.co/a.jpg?t=1&u=2',
  )
  assert.equal(srcImage("<img alt='x' src='https://y/b.png'>"), 'https://y/b.png')
})

test('HTML sans image : inchange', () => {
  assert.equal(srcImage('<p>texte</p>'), '<p>texte</p>')
})
