import { useStore } from '../store'
import { PageHeader } from '../components/ui'

export default function Users() {
  const { state, dispatch, user: me } = useStore()

  return (
    <>
      <PageHeader
        title="User Management"
        subtitle="Customers sign up on their own. Promote an account to staff or admin here."
      />

      <div className="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Change role</th>
            </tr>
          </thead>
          <tbody>
            {state.users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>
                  <span className={`role role-${u.role}`}>{u.role}</span>
                </td>
                <td>
                  {u.id === me.id ? (
                    <span className="muted small">This is you</span>
                  ) : (
                    <select
                      value={u.role}
                      onChange={(e) => {
                        const role = e.target.value
                        if (confirm(`Change ${u.name}'s role to ${role}?`))
                          dispatch({ type: 'SET_USER_ROLE', id: u.id, role })
                      }}
                    >
                      <option value="customer">Customer</option>
                      <option value="staff">Staff</option>
                      <option value="admin">Admin</option>
                    </select>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
