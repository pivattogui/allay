import { Eye, EyeOff, Lock, User } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthError, AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/button'
import { IconSwap } from '@/components/ui/icon-swap'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { login as loginApi } from '@/lib/api'
import { useAuthStore } from '@/stores'

export function LoginPage() {
  const navigate = useNavigate()
  const login = useAuthStore((s) => s.login)

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const data = await loginApi(username, password)
      login(data.token)
      navigate('/servers')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout title="Sign in">
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {error && <AuthError>{error}</AuthError>}

        <Field label="Username" htmlFor="username">
          <Input
            id="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            leadingIcon={User}
            fieldSize="lg"
            placeholder="Enter your username"
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            disabled={loading}
          />
        </Field>

        <Field label="Password" htmlFor="password">
          <Input
            id="password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            leadingIcon={Lock}
            fieldSize="lg"
            placeholder="Enter your password"
            aria-invalid={error ? true : undefined}
            required
            autoComplete="current-password"
            disabled={loading}
            trailing={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="-mr-1.5 grid size-7 place-items-center rounded-chip text-muted transition-colors duration-fast hover:text-text"
              >
                <IconSwap icon={Eye} activeIcon={EyeOff} isActive={showPassword} />
              </button>
            }
          />
        </Field>

        <Button type="submit" variant="primary" size="xl" className="w-full" isLoading={loading}>
          {loading ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  )
}
