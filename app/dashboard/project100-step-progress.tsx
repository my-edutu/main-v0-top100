export function Project100StepProgress({ steps, step, label, progressText }: {
  steps: readonly string[]
  step: number
  label: string
  progressText?: string
}) {
  const progress = `${step + 1} of ${steps.length}`

  return (
    <>
      <ol className="project100-progress" aria-label={`${label}: ${progressText ?? progress}`}>
        {steps.map((item, index) => (
          <li key={item} aria-current={index === step ? 'step' : undefined}
            className={index === step ? 'is-active' : index < step ? 'is-complete' : undefined}>
            <span>{index + 1}</span><span>{item}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-[#625B52]">{progressText ?? `Step ${progress}`}</p>
    </>
  )
}
