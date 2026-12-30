import { test, expect } from '../../fixtures/test';
import { installMockSession, MOCK_ORG } from '../../utils/mock-session';
import { regression, smoke } from '../../utils/tags';

const ROOM_ID = 'room-e2e-1';
const STUDENT_ID = 'student-peer-1';

const MOCK_ROOM = {
  id: ROOM_ID,
  title: 'Frontend Engineer Discussion',
  organization_id: MOCK_ORG.id,
  unread_count: 2,
  counterpart: {
    id: STUDENT_ID,
    kind: 'student',
    name: 'Ananya Verma',
    thumbnail: '',
    presence: { is_online: true, last_seen_at: null },
  },
  last_message_preview: {
    message_id: 'msg-1',
    text: 'Hello, I shared my portfolio link!',
    sender: 'Ananya Verma',
    created_at: new Date().toISOString(),
  },
  websocket: { namespace: 'recruit_discussion' },
};

const INITIAL_MESSAGES = [
  {
    id: 'msg-1',
    room_id: ROOM_ID,
    created_by: STUDENT_ID,
    user_name: 'Ananya Verma',
    message: 'Hello, I shared my portfolio link!',
    created_at: new Date(Date.now() - 60_000).toISOString(),
  },
];

test.describe('Messaging workspace (/messages)', () => {
  test('HR can list rooms, open a conversation, send a message, validate file types, and open candidate profile', smoke, async ({ page }) => {
    await installMockSession(page, 'hr');
    let markedRead = false;
    let sentText = '';

    await page.route(/\/recruit\/v1\/messages\/rooms(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: [MOCK_ROOM] }) }),
    );
    await page.route(new RegExp(`/recruit/v1/messages/rooms/${ROOM_ID}$`), (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: { ...MOCK_ROOM, participants: [{ id: STUDENT_ID }] } }),
      }),
    );
    await page.route(new RegExp(`/recruit/v1/messages/rooms/${ROOM_ID}/messages`), (r) => {
      if (r.request().method() === 'POST') {
        sentText = 'Thanks Ananya, reviewing it now!';
        return r.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            status: 'success',
            data: {
              id: 'msg-2',
              room_id: ROOM_ID,
              created_by: 'user-hr-e2e',
              user_name: 'E2E HR User',
              message: sentText,
              created_at: new Date().toISOString(),
            },
          }),
        });
      }
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: INITIAL_MESSAGES }) });
    });
    await page.route(new RegExp(`/recruit/v1/profiles/${STUDENT_ID}$`), (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: { id: STUDENT_ID, name: 'Ananya Verma', email: 'ananya@example.com', branch: 'CS', semester: 7, cgpa: 8.9 },
        }),
      }),
    );
    await page.route(new RegExp(`/recruit/v1/messages/rooms/${ROOM_ID}/last-read`), (r) => {
      markedRead = true;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: true }) });
    });

    await page.goto('/messages', { waitUntil: 'domcontentloaded' });
    await expect(page.getByPlaceholder('Search conversations')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Ananya Verma')).toBeVisible();

    // Open thread: URL updates with ?room_id, messages load, and last-read is sent.
    await page.getByRole('button', { name: /Ananya Verma/ }).click();
    await expect(page).toHaveURL(new RegExp(`room_id=${ROOM_ID}`));
    await expect(page.getByText('Hello, I shared my portfolio link!').first()).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => markedRead).toBe(true);

    // Invalid file type rejected client-side.
    await page.locator('input[type="file"]').setInputFiles({
      name: 'bad.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not allowed'),
    });
    await expect(page.getByText('Only images, audio, and PDF files are allowed.')).toBeVisible();

    // Send a text message and confirm it appears in the conversation.
    const composer = page.getByPlaceholder('Type a message…');
    await composer.fill('Thanks Ananya, reviewing it now!');
    await composer.press('Enter');
    await expect.poll(() => sentText).toBe('Thanks Ananya, reviewing it now!');
    await expect(page.getByText('Thanks Ananya, reviewing it now!').first()).toBeVisible({ timeout: 15_000 });

    // Clicking the student counterpart header navigates to /profile/:studentId.
    await page.getByRole('button', { name: /Ananya Verma\s+Online/i }).click();
    await expect(page).toHaveURL(new RegExp(`/profile/${STUDENT_ID}$`), { timeout: 15_000 });
  });

  test('student sees empty state when no conversations exist', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    await page.goto('/messages', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('No conversations yet')).toBeVisible({ timeout: 30_000 });
  });
});
