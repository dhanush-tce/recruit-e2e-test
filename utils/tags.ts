/**
 * Test "details" helpers. Known open bugs are written as tests that assert the
 * CORRECT behaviour and are declared with test.fail(...): they pass (as
 * "expected to fail") while the bug exists, and turn red with
 * "Expected to fail, but passed" as soon as the bug is fixed - time to delete
 * the test.fail marker and close the ticket.
 */
export const smoke = { tag: ['@smoke', '@regression'] };
export const regression = { tag: ['@regression'] };

export function knownBug(id: string, description: string) {
  return {
    tag: ['@regression', '@known-bug'],
    annotation: { type: 'issue', description: `${id}: ${description}` },
  };
}
