import { Check, Lock, User } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthError, AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { login as loginApi, setupAdmin } from '@/lib/api'
import { useAuthStore } from '@/stores'

export function SetupPage() {
  const navigate = useNavigate()
  const setSetupRequired = useAuthStore((s) => s.setSetupRequired)
  const login = useAuthStore((s) => s.login)

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')

    if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
      setError('Username may only contain letters, numbers, and . _ -')
      return
    }

    if (username.length < 3 || username.length > 32) {
      setError('Username must be between 3 and 32 characters')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    if (password.length < 8 || password.length > 72) {
      setError('Password must be between 8 and 72 characters')
      return
    }

    setLoading(true)

    try {
      await setupAdmin(username, password)
      // The setup endpoint creates the account but opens no session, so sign in
      // with the same credentials and land on the empty server list.
      const { token } = await loginApi(username, password)
      login(token)
      setSetupRequired(false)
      navigate('/servers', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection error')
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Create the admin account"
      description="This account signs in to Allay and manages every server on this host."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        {error && <AuthError>{error}</AuthError>}

        <Field
          label="Username"
          htmlFor="username"
          hint="3 to 32 characters: letters, numbers, dot, underscore, hyphen"
          hintId="username-hint"
        >
          <Input
            id="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            leadingIcon={User}
            fieldSize="lg"
            placeholder="Choose a username"
            aria-describedby="username-hint"
            required
            minLength={3}
            maxLength={32}
            pattern="[a-zA-Z0-9_.\-]+"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            disabled={loading}
          />
        </Field>

        <Field label="Password" htmlFor="password" hint="8 to 72 characters" hintId="password-hint">
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            leadingIcon={Lock}
            fieldSize="lg"
            placeholder="Create a password"
            aria-describedby="password-hint"
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            disabled={loading}
          />
        </Field>

        <Field label="Confirm password" htmlFor="confirmPassword">
          <Input
            id="confirmPassword"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            leadingIcon={Check}
            fieldSize="lg"
            placeholder="Confirm your password"
            required
            autoComplete="new-password"
            disabled={loading}
          />
        </Field>

        <Button type="submit" variant="primary" size="xl" className="w-full" isLoading={loading}>
          {loading ? 'Creating account…' : 'Create account'}
        </Button>

        <p className="-mt-1 text-13 text-muted">Next, you create your first server.</p>
      </form>
    </AuthLayout>
  )
}
