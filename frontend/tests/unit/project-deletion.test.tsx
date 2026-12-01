import { createAppStore } from '@/app/store/store'
import {
  identityReceived,
  tokenReceived,
} from '@/features/auth/store/authSlice'
import { ProjectDeletionNotice } from '@/features/projects/components/ProjectDeletionNotice'
import { agencyId } from '@/mocks/fixtures'
import { mockState } from '@/mocks/handlers'
import { demoProjectId, productDb } from '@/mocks/productDb'
import { workspaceApi } from '@/services/api/resourceApi'
import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { expect, it } from 'vitest'

const root = `workspaces/${agencyId}/projects/${demoProjectId}`
const receiptPath = `workspaces/${agencyId}/project-deletions/${demoProjectId}`
function actor(email = 'owner@studio.example') {
  const store = createAppStore()
  mockState.activeEmail = email
  mockState.token = `synthetic-deletion-${email}`
  const account = mockState.accounts[email]
  store.dispatch(
    identityReceived({ user: account.user, memberships: account.memberships }),
  )
  store.dispatch(
    tokenReceived({ accessToken: mockState.token, expiresIn: 300 }),
  )
  return store
}
async function requestDeletion(store: ReturnType<typeof createAppStore>) {
  return store
    .dispatch(
      workspaceApi.endpoints.command.initiate({
        url: root + '/delete-request',
        method: 'POST',
        body: {
          expectedVersion: productDb.projects[demoProjectId].project.version,
        },
      }),
    )
    .unwrap()
}
it('revokes access, hides the project, and reports retained, retrying and completed cleanup', async () => {
  const store = actor()
  try {
    expect(await requestDeletion(store)).toMatchObject({
      projectState: 'DELETION_PENDING',
    })
    expect(
      productDb.projects[demoProjectId].contacts.every(
        (contact) => contact.state === 'REVOKED',
      ),
    ).toBe(true)
    expect(productDb.client).toBeNull()
    const hidden = await store.dispatch(
      workspaceApi.endpoints.read.initiate(root),
    )
    expect(hidden).toMatchObject({ error: { status: 404 } })
    render(
      <Provider store={store}>
        <ProjectDeletionNotice workspace={agencyId} project={demoProjectId} />
      </Provider>,
    )
    await screen.findByText(
      /Client access is revoked. Permanent cleanup is scheduled after/,
    )
    const receipt = productDb.projects[demoProjectId].deletion!
    expect(
      Date.parse(receipt.purgeAfter) - Date.parse(receipt.requestedAt),
    ).toBeGreaterThanOrEqual(30 * 86400000 - 1000)
    receipt.state = 'CLEANING'
    receipt.failureCode = 'CLEANUP_RETRY'
    store.dispatch(workspaceApi.util.invalidateTags(['Product']))
    await screen.findByText(/Access remains revoked. The worker will retry/)
    receipt.state = 'SUCCEEDED'
    receipt.failureCode = null
    store.dispatch(workspaceApi.util.invalidateTags(['Product']))
    await screen.findByText('Permanent deletion completed.')
  } finally {
    store.dispatch(workspaceApi.util.resetApiState())
  }
})
it('denies deletion receipts to members and foreign workspace lookups', async () => {
  const owner = actor()
  await requestDeletion(owner)
  try {
    const foreign = await owner.dispatch(
      workspaceApi.endpoints.read.initiate(
        `workspaces/99999999-9999-4999-8999-999999999999/project-deletions/${demoProjectId}`,
      ),
    )
    expect(foreign).toMatchObject({ error: { status: 404 } })
    expect(foreign.data).toBeUndefined()
  } finally {
    owner.dispatch(workspaceApi.util.resetApiState())
  }
  const member = actor('member@studio.example')
  try {
    const denied = await member.dispatch(
      workspaceApi.endpoints.read.initiate(receiptPath),
    )
    expect(denied).toMatchObject({ error: { status: 403 } })
    expect(denied.data).toBeUndefined()
  } finally {
    member.dispatch(workspaceApi.util.resetApiState())
  }
})
