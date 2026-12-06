import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { cookies, headers } from 'next/headers'
import { connection } from 'next/server'
import { ThemeProvider } from 'next-themes'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages } from 'next-intl/server'
import './globals.css'
import { ThemeAppearanceProvider } from '@/components/theme-appearance-provider'
import { SonnerToaster } from '@/components/sonner-toaster'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CommandMenu } from '@/components/command-menu'
import { FluidCursor } from '@/components/ui/fluid-cursor'
import { TaskCenter } from '@/components/task-center'
import { QueryProvider } from '@/components/providers/query-provider'
import { ServiceWorkerRegistrar } from '@/components/providers/service-worker-registrar'
import { WebVitalsReporter } from '@/components/providers/web-vitals-reporter'
import { RouteScrollReset } from '@/components/route-scroll-reset'
import { AuthGuard } from '@/components/auth-guard'
import { BRAND_ASSETS, BRAND_DESCRIPTION, BRAND_NAME } from '@/lib/brand'
import {
  normalizeSurfaceTheme,
  normalizeThemeColorCookie,
  SURFACE_THEME_COOKIE_KEY,
  THEME_COLOR_COOKIE_KEY,
} from '@/lib/theme-surface'

export const metadata: Metadata = {
  title: `${BRAND_NAME} - 知识库`,
  description: BRAND_DESCRIPTION,
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: BRAND_ASSETS.favicon, sizes: 'any', type: 'image/svg+xml' },
      { url: BRAND_ASSETS.icon192, sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: BRAND_ASSETS.appIcon, sizes: '512x512', type: 'image/png' }],
  },
}

type RootLayoutProps = {
  children: ReactNode
}

export default async function RootLayout({ children }: Readonly<RootLayoutProps>) {
  await connection()

  const enableFluidCursor = process.env.NEXT_PUBLIC_ENABLE_FLUID_CURSOR === '1'
  const [locale, messages, requestHeaders, appearanceCookies] = await Promise.all([
    getLocale(),
    getMessages(),
    headers(),
    cookies(),
  ])
  const cspNonce = requestHeaders.get('x-nonce') ?? undefined
  const surfaceTheme = normalizeSurfaceTheme(appearanceCookies.get(SURFACE_THEME_COOKIE_KEY)?.value)
  const themeColorOverride = normalizeThemeColorCookie(appearanceCookies.get(THEME_COLOR_COOKIE_KEY)?.value)

  return (
    <html
      lang={locale}
      dir="ltr"
      suppressHydrationWarning
      className="h-full overflow-hidden"
      data-surface-theme={surfaceTheme}
      data-theme-color={themeColorOverride?.slice(1)}
    >
      {/* Lock window scrolling: the app uses panel-internal scrolling for better UX. */}
      <head>
        <link
          rel="preload"
          href="/fonts/ragvia-ui/font-005.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="font-sans h-dvh overflow-hidden">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
            nonce={cspNonce}
          >
            <QueryProvider>
              <TooltipProvider delayDuration={500} skipDelayDuration={400}>
                <ServiceWorkerRegistrar />
                <WebVitalsReporter />
                <SonnerToaster />
                <ThemeAppearanceProvider />
                <RouteScrollReset />
                {enableFluidCursor ? <FluidCursor /> : null}
                <AuthGuard>
                  <CommandMenu />
                  <TaskCenter />
                  {children}
                </AuthGuard>
              </TooltipProvider>
            </QueryProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
