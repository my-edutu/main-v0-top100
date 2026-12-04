"use client"

import { useState } from "react"
import { Share2 } from "lucide-react"

export function PageShare({ title }: { title: string }) {
  const [message, setMessage] = useState("")
  const [manualUrl, setManualUrl] = useState("")

  async function share() {
    setMessage("")
    setManualUrl("")
    const url = window.location.origin + window.location.pathname
    if (navigator.share) {
      try {
        await navigator.share({ title, url })
        return
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setMessage("Link copied")
    } catch {
      setManualUrl(url)
      setMessage("Copy the page link below")
    }
  }

  return (
    <>
      <button type="button" onClick={share}><Share2 size={16} aria-hidden="true" /> Share</button>
      <span role="status">{message}</span>
      {manualUrl && <input aria-label="Page link" readOnly value={manualUrl} onFocus={event => event.target.select()} />}
    </>
  )
}
