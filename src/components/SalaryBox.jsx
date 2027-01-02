import { useEffect, useState } from 'react'
import { fmtRM } from '../lib/money.js'
import { parseMoney, salaryBurden } from '../lib/mortgage.js'
import { salaryBandCopy } from '../lib/plainCopy.js'

const rm = v => (v == null || Number.isNaN(v) ? '—' : fmtRM(v))

/** Share of salary the instalment takes. Salary is kept on this device only. */
export function SalaryBox({ inst, salary, onSave, t }) {
  const [raw, setRaw] = useState(() => (salary != null ? String(Math.round(salary)) : ''))
  useEffect(() => {
    setRaw(salary != null ? String(Math.round(salary)) : '')
  }, [salary])
  const burden = salaryBurden(inst, salary)
  const bandColor = burden?.band === 'comfortable' ? '#059669' : burden?.band === 'tight' ? '#d97706' : '#e11d48'

  return (
    <section className="rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)]" data-testid="salary-box">
      <div className="text-[12px] text-slate-500">{t('月供占月薪的比例', 'Instalment as a share of salary')}</div>
      {burden ? (
        <>
          <div className="mt-0.5 flex items-end gap-3">
            <div className="text-[28px] font-semibold tabular-nums leading-none tracking-tight text-slate-900">{burden.pct.toFixed(0)}%</div>
            <div className="pb-0.5 text-[13px] font-medium" style={{ color: bandColor }}>{salaryBandCopy(burden.band, t)}</div>
          </div>
          <p className="mt-2 text-[12px] text-slate-500 leading-snug">
            {t(`月供 ${rm(inst)}，以你填写的月薪 ${rm(salary)} 来算。这只是一般参考：30% 以下比较轻松，30%–40% 有点紧，超过 40% 压力较大。不是银行审批标准。`,
              `The instalment is ${rm(inst)} against the monthly salary you entered, ${rm(salary)}. This is only a general guideline: under 30% is comfortable, 30–40% is tight, and over 40% is stretched. It is not a bank’s approval rule.`)}
          </p>
        </>
      ) : (
        <p className="mt-1 text-[13px] text-slate-600 leading-snug">{t('填写月薪后，可以看到月供大概占收入的多少。', 'Enter your monthly salary to see how much of it the instalment would take.')}</p>
      )}
      <label className="mt-3 flex items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
        <div className="flex-1 min-w-0">
          <div className="text-[12px] text-slate-500">{t('月薪（RM）', 'Monthly salary (RM)')}</div>
          <div className="flex items-baseline gap-1">
            <span className="text-[13px] text-slate-500">RM</span>
            <input
              data-testid="inline-salary"
              inputMode="decimal"
              className="w-full bg-transparent outline-none text-[16px] font-semibold tabular-nums text-slate-900"
              placeholder="8,000"
              value={raw}
              onChange={e => setRaw(e.target.value)}
              onBlur={() => onSave(parseMoney(raw))}
            />
          </div>
        </div>
        <button type="button" data-testid="inline-salary-save" onClick={() => onSave(parseMoney(raw))}
          className="shrink-0 h-11 sm:h-8 px-4 sm:px-3 rounded-full bg-slate-900 text-white text-[12px] font-medium">{t('保存', 'Save')}</button>
      </label>
    </section>
  )
}
