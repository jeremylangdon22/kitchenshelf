'use client'

import { useAuth } from '@clerk/nextjs'
import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import 'swagger-ui-react/swagger-ui.css'

const SwaggerUI = dynamic(() => import('swagger-ui-react'), { ssr: false })

const TOKEN_TTL_MS = 55_000

const hideAuthBtn = () => ({ wrapComponents: { AuthorizeBtnContainer: () => () => null } })
const SWAGGER_PLUGINS = [hideAuthBtn]

export default function ApiDocsPage() {
  const { getToken } = useAuth()
  const tokenRef = useRef<string | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    async function refresh() {
      tokenRef.current = await getToken()
      setReady(true)
    }
    refresh()
    const interval = setInterval(refresh, TOKEN_TTL_MS)
    return () => clearInterval(interval)
  }, [])

  if (!ready) return null

  return (
    <SwaggerUI
      url={`${process.env.NEXT_PUBLIC_API_URL}/openapi.json`}
      plugins={SWAGGER_PLUGINS}
      requestInterceptor={req => {
        if (tokenRef.current) req.headers['Authorization'] = `Bearer ${tokenRef.current}`
        return req
      }}
    />
  )
}
