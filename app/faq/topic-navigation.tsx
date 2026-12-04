"use client"

import { useEffect } from "react"
import { ChevronDown } from "lucide-react"
import styles from "./faq.module.css"

export function TopicNavigation({ topics }: { topics: { id: string; title: string }[] }) {
  useEffect(() => {
    function openLinkedAnswer() {
      const target = document.getElementById(window.location.hash.slice(1))
      if (target instanceof HTMLDetailsElement) {
        target.open = true
        target.scrollIntoView({ block: "start" })
      }
    }

    openLinkedAnswer()
    window.addEventListener("hashchange", openLinkedAnswer)
    return () => window.removeEventListener("hashchange", openLinkedAnswer)
  }, [])

  return (
    <label className={styles.topicSelect}>
      <select aria-label="Jump to topic" defaultValue="" onChange={event => {
        const select = event.currentTarget
        window.location.hash = select.value
        document.getElementById(select.value)?.focus()
        select.value = ""
      }}>
        <option value="" disabled>Jump to topic</option>
        {topics.map(topic => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
      </select>
      <ChevronDown size={15} aria-hidden="true" />
    </label>
  )
}
