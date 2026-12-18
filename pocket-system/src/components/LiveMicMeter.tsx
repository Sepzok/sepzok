import { useT } from '../lib/i18n/react'
import { micMeterPct } from '../lib/speech/micLevel.ts'

export function LiveMicMeter(props: {
  rms: number
  floorRms: number
  ceilRms: number
  active?: boolean
}) {
  const t = useT()
  const fill = props.active ? micMeterPct(props.rms) : 0
  const floorPct = micMeterPct(props.floorRms)
  const ceilPct = micMeterPct(props.ceilRms)
  const inBand =
    props.active &&
    props.rms >= props.floorRms &&
    props.rms <= props.ceilRms
  const over = props.active && props.rms > props.ceilRms
  return (
    <div
      className={`live-mic-meter${props.active ? ' is-active' : ''}`}
      role="meter"
      aria-label={t('settings.speech.micLevel')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={fill}
    >
      <div className="live-mic-meter-track">
        <span
          className="live-mic-meter-band"
          style={{
            left: `${floorPct}%`,
            width: `${Math.max(0, ceilPct - floorPct)}%`,
          }}
        />
        <span
          className={`live-mic-meter-fill${
            over ? ' is-hot' : inBand ? ' is-loud' : ''
          }`}
          style={{ width: `${fill}%` }}
        />
      </div>
    </div>
  )
}
