import './globals.css'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '🔮 Predict Anything',
  description: 'Create prediction markets on anything. AI resolves them.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
