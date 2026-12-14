import { useEffect, useMemo, useState } from 'react';
import './App.css';
import {
  DEFAULT_ROWS,
  SHIFT_PATTERNS,
  SSIA_LEVELS,
  TIERS,
  formatCurrency,
  parseHours,
} from './config/rates';
import { parseRosterCommand } from './utils/rosterParser';

const STORAGE_KEY = 'eon_guard_quote_v1';

export default function App() {
  const [ssiaId, setSsiaId] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved).ssiaId || 'SSIA 1' : 'SSIA 1';
  });

  const [tierId, setTierId] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved).tierId || 'tier1' : 'tier1';
  });

  const [rows, setRows] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved).rows || DEFAULT_ROWS : DEFAULT_ROWS;
  });

  const [margin, setMargin] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved).margin ?? 10 : 10;
  });

  const [addGst, setAddGst] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? Boolean(JSON.parse(saved).addGst) : false;
  });

  const [rosterInput, setRosterInput] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ssiaId, tierId, rows, margin, addGst })
    );
  }, [ssiaId, tierId, rows, margin, addGst]);

  const selectedSsia = SSIA_LEVELS.find((s) => s.id === ssiaId) || SSIA_LEVELS[0];
  const selectedTier = TIERS.find((t) => t.id === tierId) || TIERS[0];

  const calculatedRows = useMemo(() => {
    return SHIFT_PATTERNS.map((pattern) => {
      const row = rows[pattern.id] || { guards: 0, hours: '0' };
      const guards = Math.max(0, parseInt(row.guards, 10) || 0);
      const hoursEach = parseHours(row.hours);
      const rate = Number((pattern.baseRate * selectedSsia.multiplier).toFixed(2));
      const guardHours = guards * hoursEach;
      const amount = guardHours * rate;

      return {
        ...pattern,
        guards,
        hoursInput: row.hours,
        hoursEach,
        rate,
        guardHours,
        amount,
      };
    });
  }, [rows, selectedSsia]);

  const totals = useMemo(() => {
    const totalGuardHours = calculatedRows.reduce((sum, r) => sum + r.guardHours, 0);
    const subtotalExGst = calculatedRows.reduce((sum, r) => sum + r.amount, 0);
    const withMargin = subtotalExGst * (1 + (Number(margin) || 0) / 100);
    const gstAmount = addGst ? withMargin * 0.1 : 0;
    const grandTotal = withMargin + gstAmount;

    return {
      totalGuardHours,
      subtotalExGst,
      withMargin,
      gstAmount,
      grandTotal,
    };
  }, [calculatedRows, margin, addGst]);

  const clientWording = useMemo(() => {
    const activeLines = calculatedRows
      .filter((r) => r.guardHours > 0)
      .map(
        (r) =>
          `- ${r.name} (${r.window}): ${r.guards} guard(s) × ${r.hoursEach.toFixed(
            2
          )} hrs = ${r.guardHours.toFixed(2)} hrs @ ${formatCurrency(r.rate)}/hr`
      );

    return [
      `EON PROTECTION — SECURITY GUARD QUOTATION (${selectedSsia.label})`,
      `Rate Table: FY27 ADHOC (Includes first aid allowances, fixed until 30 June 2027)`,
      `Customer Tier: ${selectedTier.label} (${selectedTier.description})`,
      ``,
      `Shift Breakdown:`,
      ...(activeLines.length ? activeLines : ['- No shifts entered']),
      ``,
      `Total Guard-Hours: ${totals.totalGuardHours.toFixed(2)} h`,
      `Subtotal (ex GST): ${formatCurrency(totals.subtotalExGst)}`,
      `Applied Margin: ${margin}%`,
      `Total ${addGst ? 'inc GST (10%)' : 'ex GST'}: ${formatCurrency(totals.grandTotal)}`,
    ].join('\n');
  }, [calculatedRows, selectedSsia, selectedTier, totals, margin, addGst]);

  const handleRowChange = (id, field, value) => {
    setRows((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        [field]: value,
      },
    }));
  };

  const handleTierSelect = (tier) => {
    setTierId(tier.id);
    setMargin(tier.margin);
  };

  const handleClearHours = () => {
    const cleared = {};
    for (const p of SHIFT_PATTERNS) {
      cleared[p.id] = { guards: 0, hours: '0' };
    }
    setRows(cleared);
    setStatusMsg('Hours cleared.');
  };

  const handleParseRoster = () => {
    if (!rosterInput.trim()) return;
    const result = parseRosterCommand(rosterInput);
    if (Object.keys(result.updates).length > 0) {
      setRows((prev) => ({ ...prev, ...result.updates }));
    }
    if (result.margin !== null) setMargin(result.margin);
    if (result.addGst !== null) setAddGst(result.addGst);

    setStatusMsg(
      result.matchedCount > 0
        ? result.notes.length > 0
          ? result.notes.join(' · ')
          : `Updated ${result.matchedCount} item(s) from roster text.`
        : 'Could not parse. Try e.g. "3 guards 4pm to 10pm" or "Saturday 2 guards 12 hours".'
    );
  };

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatusMsg(`${label} copied to clipboard.`);
    } catch {
      setStatusMsg(`Could not copy ${label}.`);
    }
  };

  return (
    <div className="app-container">
      <header className="header">
        <div>
          <div className="brand-tag">EON PROTECTION INTERNAL TOOL</div>
          <h1>Guard quote builder</h1>
          <p className="subtitle">
            FY27 ADHOC rate table · Includes first aid allowances, excludes GST, fixed until 30 June 2027.
          </p>
        </div>
        <button className="btn no-print" onClick={handleClearHours}>
          Clear hours
        </button>
      </header>

      <div className="main-grid">
        <div>
          <section className="card">
            <h2 className="card-title">SSIA Level</h2>
            <div className="pill-grid">
              {SSIA_LEVELS.map((level) => (
                <button
                  key={level.id}
                  className={`pill-btn ${ssiaId === level.id ? 'active' : ''}`}
                  onClick={() => setSsiaId(level.id)}
                >
                  <span className="pill-label">{level.label}</span>
                  <span className="pill-sub">×{level.multiplier.toFixed(3)}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="card">
            <h2 className="card-title">Customer Tier</h2>
            <div className="pill-grid">
              {TIERS.map((tier) => (
                <button
                  key={tier.id}
                  className={`pill-btn ${tierId === tier.id ? 'active' : ''}`}
                  onClick={() => handleTierSelect(tier)}
                >
                  <span className="pill-label">{tier.label}</span>
                  <span className="pill-sub">{tier.description}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="card no-print">
            <h2 className="card-title">Describe the roster or give a command</h2>
            <div className="roster-box">
              <textarea
                className="roster-textarea"
                placeholder='e.g. "Monday to Friday day shift 2 guards 8.5 hours; Saturday 2 guards 12 hours; 15% margin; add GST"'
                value={rosterInput}
                onChange={(e) => setRosterInput(e.target.value)}
              />
              <div className="roster-actions">
                <span className="hint">{statusMsg || 'Offline parser: supports shifts, guards, hours, margin %, and GST.'}</span>
                <button className="btn btn-accent" onClick={handleParseRoster}>
                  Fill the quote
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <h2 className="card-title">Shift Pattern</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Shift Pattern</th>
                    <th className="text-right">Rate / Hr</th>
                    <th className="text-right">Guards</th>
                    <th className="text-right">Hours Each</th>
                    <th className="text-right">Guard-Hours</th>
                    <th className="text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {calculatedRows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="shift-name">{row.name}</div>
                        <div className="shift-window">{row.window}</div>
                      </td>
                      <td className="text-right">{formatCurrency(row.rate)}</td>
                      <td className="text-right">
                        <input
                          type="number"
                          min="0"
                          className="num-input"
                          value={row.guards}
                          onChange={(e) => handleRowChange(row.id, 'guards', e.target.value)}
                        />
                      </td>
                      <td className="text-right">
                        <input
                          type="text"
                          className="num-input"
                          value={row.hoursInput}
                          onChange={(e) => handleRowChange(row.id, 'hours', e.target.value)}
                        />
                      </td>
                      <td className="text-right">{row.guardHours.toFixed(2)} h</td>
                      <td className="text-right">{formatCurrency(row.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card">
            <h2 className="card-title">Quote wording for the client</h2>
            <textarea className="wording-box" readOnly value={clientWording} />
            <button
              className="btn no-print"
              onClick={() => copyText(clientWording, 'Client wording')}
            >
              Copy client wording
            </button>
          </section>
        </div>

        <aside className="card sidebar-card">
          <h2 className="card-title">Quote total</h2>
          <div className="hint">
            {selectedSsia.label} · {selectedTier.label}
          </div>
          <div className="total-big">{formatCurrency(totals.grandTotal)}</div>
          <div className="hint" style={{ marginBottom: 14 }}>
            {addGst ? 'Total inc GST (10%)' : 'Total ex GST'}
          </div>

          <div className="summary-row">
            <span>Total Guard-hours</span>
            <strong>{totals.totalGuardHours.toFixed(2)} h</strong>
          </div>
          <div className="summary-row">
            <span>Subtotal ex GST</span>
            <strong>{formatCurrency(totals.subtotalExGst)}</strong>
          </div>
          {addGst && (
            <div className="summary-row">
              <span>GST (10%)</span>
              <strong>{formatCurrency(totals.gstAmount)}</strong>
            </div>
          )}

          <div className="control-group no-print">
            <label htmlFor="margin-input">Margin on rates (%)</label>
            <input
              id="margin-input"
              type="number"
              min="0"
              max="200"
              className="num-input"
              style={{ width: '100%', textAlign: 'left' }}
              value={margin}
              onChange={(e) => setMargin(e.target.value)}
            />
          </div>

          <label className="checkbox-row no-print">
            <input
              type="checkbox"
              checked={addGst}
              onChange={(e) => setAddGst(e.target.checked)}
            />
            Add GST (10%)
          </label>

          <div className="sidebar-actions no-print">
            <button
              className="btn btn-primary"
              onClick={() => copyText(clientWording, 'Quote')}
            >
              Copy quote
            </button>
            <button className="btn" onClick={() => window.print()}>
              Print / Save PDF
            </button>
            <button className="btn" onClick={handleClearHours}>
              Clear hours
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
