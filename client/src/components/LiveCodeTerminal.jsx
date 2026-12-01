import React, { useState, useEffect } from 'react';
import { Play, Sparkles, Loader2, Database } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { executeSqlInBrowser, SQL_SCHEMA_HINT } from '../utils/sqlSandbox';

const DEFAULT_TEMPLATES = {
  python: `# Write your Python solution here\ndef solve():\n    pass\n\nif __name__ == "__main__":\n    print("Ready")\n`,
  cpp: `#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Ready" << endl;\n    return 0;\n}\n`,
  java: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Ready");\n    }\n}\n`,
  sql: `-- Query against Employees, Departments, Users, Orders\nSELECT d.dept_name, COUNT(e.emp_id) AS headcount, ROUND(AVG(e.salary), 0) AS avg_salary\nFROM Departments d\nLEFT JOIN Employees e ON d.dept_id = e.dept_id\nGROUP BY d.dept_id, d.dept_name\nORDER BY avg_salary DESC;\n`,
};

export function LiveCodeTerminal({
  challenge,
  conversationHistory,
  onKoraReviewResponse,
}) {
  const [language, setLanguage] = useState(challenge?.language || 'python');
  const [codeByLang, setCodeByLang] = useState({
    ...DEFAULT_TEMPLATES,
    ...(challenge?.language && challenge?.starterCode
      ? { [challenge.language]: challenge.starterCode }
      : {}),
  });
  const [running, setRunning] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [stdout, setStdout] = useState('');
  const [stderr, setStderr] = useState('');
  const [sqlResult, setSqlResult] = useState(null);

  useEffect(() => {
    if (challenge?.language) {
      setLanguage(challenge.language);
      if (challenge.starterCode) {
        setCodeByLang((prev) => ({
          ...prev,
          [challenge.language]: challenge.starterCode,
        }));
      }
      setStdout('');
      setStderr('');
      setSqlResult(null);
    }
  }, [challenge?.title, challenge?.language, challenge?.starterCode]);

  const currentCode = codeByLang[language] ?? '';

  const updateCode = (val) => {
    setCodeByLang((prev) => ({ ...prev, [language]: val }));
  };

  const handleRun = async (askKora = false) => {
    setRunning(true);
    setStderr('');
    setStdout('');
    setSqlResult(null);

    let outStr = '';
    let errStr = '';

    try {
      if (language === 'sql') {
        const res = await executeSqlInBrowser(currentCode);
        if (res.error) {
          errStr = res.error;
          setStderr(res.error);
        } else {
          setSqlResult(res);
          outStr = `${res.message}\nColumns: ${res.columns.join(', ')}\nRows: ${JSON.stringify(
            res.rows.slice(0, 10)
          )}`;
          setStdout(res.message);
        }
      } else {
        const res = await apiFetch('/code/execute', {
          method: 'POST',
          body: JSON.stringify({
            language,
            code: currentCode,
            stdin: '',
          }),
        });
        outStr = res.stdout || '';
        errStr = res.stderr || '';
        setStdout(outStr || '(program exited with no stdout)');
        setStderr(errStr);
      }
    } catch (err) {
      errStr = err.message;
      setStderr(err.message);
    } finally {
      setRunning(false);
    }

    if (askKora) {
      setReviewing(true);
      try {
        const review = await apiFetch('/interview/review-code', {
          method: 'POST',
          body: JSON.stringify({
            challenge: challenge || { title: 'Live Terminal Task', prompt: 'Candidate code review' },
            language,
            code: currentCode,
            executionOutput: outStr,
            executionError: errStr,
            conversationHistory,
          }),
        });
        onKoraReviewResponse?.({
          replyText: review.replyText,
          codeSnapshot: currentCode,
          language,
        });
      } catch (err) {
        setStderr((prev) => (prev ? `${prev}\n${err.message}` : err.message));
      } finally {
        setReviewing(false);
      }
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#0E1014] text-[#F7F7F5] border-l border-white/10">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#14171D]">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#D4933E]">
            {challenge ? `${challenge.type?.toUpperCase()} CHALLENGE` : 'LIVE CODE & SQL TERMINAL'}
          </div>
          <div className="text-sm font-semibold text-white truncate">
            {challenge?.title || 'Scratchpad · DSA & SQL'}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="bg-[#1B1F27] text-xs font-medium text-[#F7F7F5] border border-white/15 rounded-lg px-2.5 py-1.5 focus:outline-none cursor-pointer"
          >
            <option value="python">Python</option>
            <option value="cpp">C++</option>
            <option value="java">Java</option>
            <option value="sql">SQL (SQLite)</option>
          </select>

          <button
            type="button"
            disabled={running || reviewing}
            onClick={() => handleRun(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/18 text-xs font-medium text-white cursor-pointer disabled:opacity-50"
          >
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>Run</span>
          </button>

          <button
            type="button"
            disabled={running || reviewing}
            onClick={() => handleRun(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#C85A32] hover:bg-[#B24B26] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {reviewing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{reviewing ? 'Reviewing...' : 'Submit to Kora'}</span>
          </button>
        </div>
      </div>

      {/* Challenge Prompt / SQL Schema Strip */}
      {(challenge?.prompt || language === 'sql') && (
        <div className="px-4 py-2.5 bg-[#12151B] border-b border-white/8 text-xs text-white/75 space-y-1 max-h-28 overflow-y-auto dark-scroll">
          {challenge?.prompt && <div className="text-white/90">{challenge.prompt}</div>}
          {language === 'sql' && (
            <div className="flex items-start gap-1.5 text-[11px] text-[#D4933E]/90 font-mono-code">
              <Database className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{SQL_SCHEMA_HINT}</span>
            </div>
          )}
        </div>
      )}

      {/* Editor */}
      <div className="flex-1 min-h-[200px]">
        <textarea
          value={currentCode}
          onChange={(e) => updateCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              const s = e.target.selectionStart;
              const end = e.target.selectionEnd;
              updateCode(currentCode.substring(0, s) + '    ' + currentCode.substring(end));
              requestAnimationFrame(() => {
                e.target.selectionStart = e.target.selectionEnd = s + 4;
              });
            }
          }}
          spellCheck={false}
          className="w-full h-full bg-[#0E1014] text-[#EAEAE4] font-mono-code text-[13px] leading-6 p-4 resize-none focus:outline-none dark-scroll"
        />
      </div>

      {/* Output Console */}
      <div className="h-44 sm:h-52 border-t border-white/10 bg-[#0A0C0F] p-3.5 overflow-auto dark-scroll shrink-0 space-y-2">
        <div className="text-[10px] font-semibold tracking-[0.14em] uppercase text-white/45">
          OUTPUT
        </div>

        {stderr && (
          <pre className="text-xs font-mono-code text-[#F87171] whitespace-pre-wrap">{stderr}</pre>
        )}

        {stdout && (
          <pre className="text-xs font-mono-code text-white/85 whitespace-pre-wrap">{stdout}</pre>
        )}

        {sqlResult && sqlResult.columns.length > 0 && (
          <div className="overflow-x-auto border border-white/10 rounded-lg">
            <table className="w-full text-left text-xs font-mono-code border-collapse">
              <thead>
                <tr className="bg-white/6 text-[#D4933E]">
                  {sqlResult.columns.map((col) => (
                    <th key={col} className="px-2.5 py-1.5 border-b border-white/10 font-semibold">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sqlResult.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="border-b border-white/5 hover:bg-white/[0.03]">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-2.5 py-1.5 text-white/80">
                        {cell === null ? 'NULL' : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
