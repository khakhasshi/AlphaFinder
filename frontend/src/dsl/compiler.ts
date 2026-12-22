import type {
  AccountDslCompileResult,
  BlockedStaticField,
  CompilerDiagnostic,
  CompileResult,
  DagNode,
  DagStage,
  DagStageKind,
  DiagnosticGate,
  FieldClock,
  FieldSpec,
  SortType,
} from '../contracts/api';

/**
 * Real client-side Safe Factor DSL Compiler:
 * - Zero `eval`
 * - Lexer + Recursive Descent Parser with exact line/col spans
 * - 4 Institutional Anti-Leakage Static Gates:
 *   1. Whitelist & Static Snapshot Table Firewall
 *   2. Strict Positive Causal Rolling Window / Delay (d in [1, 504])
 *   3. Two-Sorted Adjustment-Anchor Type System (arXiv:2611.07751)
 *   4. Category Isolation, Field Clock Propagation & Coverage Bounds
 * - CSE-Deduplicated Staged Polars Execution DAG Planner
 */

type TokenKind =
  | 'IDENT'
  | 'NUMBER'
  | 'LPAREN'
  | 'RPAREN'
  | 'COMMA'
  | 'SEMI'
  | 'EQ'
  | 'OP'
  | 'QMARK'
  | 'COLON'
  | 'EOF';

interface Token {
  kind: TokenKind;
  value: string;
  line: number;
  col: number;
  length: number;
}

interface Span {
  line: number;
  col: number;
  length: number;
}

type AstExpr =
  | { kind: 'number'; value: number; span: Span }
  | { kind: 'ident'; name: string; span: Span }
  | { kind: 'unary'; op: '-' | '!'; arg: AstExpr; span: Span }
  | { kind: 'binary'; op: string; left: AstExpr; right: AstExpr; span: Span }
  | { kind: 'ternary'; cond: AstExpr; thenBr: AstExpr; elseBr: AstExpr; span: Span }
  | { kind: 'call'; fn: string; args: AstExpr[]; span: Span };

interface Stmt {
  target: string | null;
  expr: AstExpr;
  span: Span;
}

const CLOCK_ORDER: Record<FieldClock, number> = {
  PRE_OPEN_T: 0,
  OPEN_T: 1,
  CLOSE_T: 2,
};

function maxClock(a: FieldClock, b: FieldClock): FieldClock {
  return CLOCK_ORDER[a] >= CLOCK_ORDER[b] ? a : b;
}

interface OpDef {
  stage: 'EL' | 'TS' | 'CS' | 'GROUP';
  arity: number | [number, number];
  windowArgIndex?: number;
  minWindow?: number;
  groupArgIndex?: number;
  scalarArgIndex?: number;
  scalarBounds?: [number, number];
  anchorBehavior:
    | 'PRESERVE'
    | 'PRESERVE_SECOND'
    | 'CANCEL_TO_INVARIANT'
    | 'LOG_SHIFT'
    | 'REQUIRE_INVARIANT'
    | 'PAIRWISE_CORR'
    | 'BOOL_OUT';
  description: string;
}

export const OPERATOR_REGISTRY: Record<string, OpDef> = {
  // Elementwise & Branching
  abs: { stage: 'EL', arity: 1, anchorBehavior: 'PRESERVE', description: '绝对值' },
  sign: { stage: 'EL', arity: 1, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '符号函数 (-1/0/1)' },
  log: { stage: 'EL', arity: 1, anchorBehavior: 'LOG_SHIFT', description: '自然对数（AdjPrice 转为可加偏移 LogAdjPrice）' },
  sqrt: { stage: 'EL', arity: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '平方根' },
  clip: { stage: 'EL', arity: 3, anchorBehavior: 'REQUIRE_INVARIANT', description: '截断 clip(x, lo, hi)' },
  max: { stage: 'EL', arity: 2, anchorBehavior: 'PRESERVE', description: '两值取大' },
  min: { stage: 'EL', arity: 2, anchorBehavior: 'PRESERVE', description: '两值取小' },
  maximum: { stage: 'EL', arity: 2, anchorBehavior: 'PRESERVE', description: '逐元素较大值（max 别名）' },
  minimum: { stage: 'EL', arity: 2, anchorBehavior: 'PRESERVE', description: '逐元素较小值（min 别名）' },
  gt: { stage: 'EL', arity: 2, anchorBehavior: 'BOOL_OUT', description: '逐元素比较 x > y，输出 0/1' },
  lt: { stage: 'EL', arity: 2, anchorBehavior: 'BOOL_OUT', description: '逐元素比较 x < y，输出 0/1' },
  if_else: { stage: 'EL', arity: 3, anchorBehavior: 'PRESERVE_SECOND', description: '条件分支 if_else(cond, a, b)' },
  where: { stage: 'EL', arity: 3, anchorBehavior: 'PRESERVE_SECOND', description: '空值安全条件分支 where(cond, a, b)；cond 缺失返回 null' },
  fillna: { stage: 'EL', arity: 2, anchorBehavior: 'REQUIRE_INVARIANT', description: '常量填充缺失值' },
  // Time-Series Core & Convenience
  ts_delay: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '滞后 d 个交易日（d>=1）' },
  delay: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '滞后 d 个交易日（ts_delay 别名）' },
  ts_delta: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '差分 x[t] - x[t-d]（LogAdjPrice 差分消锚）' },
  ts_pct_change: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '百分比变化 x[t]/x[t-d]-1（消除复权锚定）' },
  returns: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '区间收益率 x/delay(x,w)-1（消除复权锚定）' },
  ts_mean: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '过去 w 日均值' },
  ts_sum: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '过去 w 日求和' },
  ts_std: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'PRESERVE', description: '过去 w 日标准差（一阶齐次）' },
  ts_min: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '过去 w 日最小值' },
  ts_max: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '过去 w 日最大值' },
  ts_ema: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '递归指数移动平均 EMA' },
  ts_ewm: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '有限 w 日归一化指数加权均值（V2）' },
  ts_wma: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '过去 w 日线性加权平均' },
  ts_decay_linear: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '完整 w 日 1..w 线性衰减加权均值（V2）' },
  // Time-Series Robust, Conditional, Event & Position V2
  ts_median: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'PRESERVE', description: '完整 w 日滚动中位数（V2）' },
  ts_mad: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'PRESERVE', description: '滚动绝对中位差 median(|x - median|)（V2）' },
  ts_quantile: { stage: 'TS', arity: 3, windowArgIndex: 1, scalarArgIndex: 2, scalarBounds: [0, 1], anchorBehavior: 'PRESERVE', description: '过去 w 日 q 分位数 ts_quantile(x, w, q)' },
  ts_rank: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '时序分位排名（消除复权锚定）' },
  ts_zscore: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '时序标准化（消除复权锚定）' },
  ts_robust_zscore: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '稳健时序标准化 (x-median)/(1.4826*MAD)（V2）' },
  ts_drawdown: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '当前正价相对 w 日峰值回撤 x/max_w(x)-1（V2 消锚）' },
  ts_count: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '完整 w 日条件非零次数（V2）' },
  ts_mean_if: { stage: 'TS', arity: 3, windowArgIndex: 2, anchorBehavior: 'PRESERVE', description: '条件滚动均值 ts_mean_if(x, cond, w)（V2）' },
  ts_bars_since: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '距最近非零条件天数，今日为 0（V2）' },
  ts_streak: { stage: 'TS', arity: 2, windowArgIndex: 1, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '截至今日连续非零天数（V2）' },
  ts_arg_max: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '过去 w 日最大值位置 1..w（精确滑窗）' },
  ts_arg_min: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '过去 w 日最小值位置 1..w（精确滑窗）' },
  ts_argmax: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '过去 w 日最大值首次位置 1..w（Qlib）' },
  ts_argmin: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '过去 w 日最小值首次位置 1..w（Qlib）' },
  ts_skew: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 3, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '过去 w 日偏度（尺度不变）' },
  // Regression & Pairwise Correlation (Qlib + V2 Centered OLS)
  ts_slope: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'PRESERVE', description: '过去 w 日线性时间趋势斜率（Qlib）' },
  ts_rsquare: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'CANCEL_TO_INVARIANT', description: '过去 w 日线性趋势 R²（尺度不变）' },
  ts_resi: { stage: 'TS', arity: 2, windowArgIndex: 1, minWindow: 2, anchorBehavior: 'PRESERVE', description: '过去 w 日线性趋势当前残差（Qlib）' },
  ts_corr: { stage: 'TS', arity: 3, windowArgIndex: 2, minWindow: 2, anchorBehavior: 'PAIRWISE_CORR', description: '过去 w 日滚动相关系数（尺度不变）' },
  ts_corr_v2: { stage: 'TS', arity: 3, windowArgIndex: 2, minWindow: 2, anchorBehavior: 'PAIRWISE_CORR', description: '中心化数值稳定 Pearson 相关（V2 满配对窗）' },
  ts_cov: { stage: 'TS', arity: 3, windowArgIndex: 2, minWindow: 2, anchorBehavior: 'REQUIRE_INVARIANT', description: '过去 w 日滚动协方差' },
  ts_beta: { stage: 'TS', arity: 3, windowArgIndex: 2, minWindow: 2, anchorBehavior: 'REQUIRE_INVARIANT', description: '滚动 OLS 斜率 ts_beta(y, x, w)（V2 中心化）' },
  ts_residual: { stage: 'TS', arity: 3, windowArgIndex: 2, minWindow: 2, anchorBehavior: 'REQUIRE_INVARIANT', description: '滚动含截距 OLS 当前残差 ts_residual(y, x, w)（V2）' },
  // Cross-Sectional (strictly inside universe_mask, partition_by=date)
  cs_rank: { stage: 'CS', arity: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '当日 PIT 池内横截面百分位排名 [0, 1]' },
  rank: { stage: 'CS', arity: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '当日 PIT 池内横截面排名（cs_rank 别名）' },
  cs_zscore: { stage: 'CS', arity: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '当日 PIT 池内横截面 Z-Score' },
  zscore: { stage: 'CS', arity: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '当日 PIT 池内横截面 Z-Score（cs_zscore 别名）' },
  cs_demean: { stage: 'CS', arity: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '当日 PIT 池内横截面去均值' },
  cs_winsorize: { stage: 'CS', arity: [1, 2], anchorBehavior: 'REQUIRE_INVARIANT', description: '当日 PIT 池内 MAD 去极值（默认 3x）' },
  winsor: { stage: 'CS', arity: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '当日 PIT 池内 2.5σ 截尾去极值' },
  winsor_mad: { stage: 'CS', arity: 2, scalarArgIndex: 1, scalarBounds: [0.01, 20], anchorBehavior: 'REQUIRE_INVARIANT', description: '当日 PIT 池内 threshold×MAD 截尾' },
  cs_scale: { stage: 'CS', arity: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '截面 L1 归一使 sum(|x|)=1' },
  cs_residual: { stage: 'CS', arity: 2, anchorBehavior: 'REQUIRE_INVARIANT', description: '逐日 PIT 池内截面含截距 OLS 残差 cs_residual(y, x)（V2）' },
  // Group Cross-Sectional (Category column OR discrete Bool expression)
  group_neutralize: { stage: 'GROUP', arity: 2, groupArgIndex: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '当日组内去均值中性化（支持 sic_code 或布尔分组）' },
  group_rank: { stage: 'GROUP', arity: 2, groupArgIndex: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '当日组内百分位排名（支持 sic_code 或布尔分组）' },
  group_zscore: { stage: 'GROUP', arity: 2, groupArgIndex: 1, anchorBehavior: 'REQUIRE_INVARIANT', description: '当日组内 Z-Score（支持 sic_code 或布尔分组）' },
};

function tokenize(source: string): { tokens: Token[]; errors: CompilerDiagnostic[] } {
  const tokens: Token[] = [];
  const errors: CompilerDiagnostic[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  while (i < source.length) {
    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++;
      col++;
      continue;
    }
    if (ch === '\n') {
      i++;
      line++;
      col = 1;
      continue;
    }
    // Line comments (# or //)
    if (ch === '#' || (ch === '/' && source[i + 1] === '/')) {
      while (i < source.length && source[i] !== '\n') {
        i++;
        col++;
      }
      continue;
    }
    // Numbers (including scientific notation like 1e-8)
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      const startCol = col;
      let num = '';
      while (i < source.length && /[0-9.]/.test(source[i])) {
        num += source[i++];
        col++;
      }
      if (i < source.length && (source[i] === 'e' || source[i] === 'E')) {
        num += source[i++];
        col++;
        if (i < source.length && (source[i] === '+' || source[i] === '-')) {
          num += source[i++];
          col++;
        }
        while (i < source.length && /[0-9]/.test(source[i])) {
          num += source[i++];
          col++;
        }
      }
      tokens.push({ kind: 'NUMBER', value: num, line, col: startCol, length: num.length });
      continue;
    }
    // Identifiers
    if (/[A-Za-z_]/.test(ch)) {
      const startCol = col;
      let ident = '';
      while (i < source.length && /[A-Za-z0-9_]/.test(source[i])) {
        ident += source[i++];
        col++;
      }
      tokens.push({ kind: 'IDENT', value: ident, line, col: startCol, length: ident.length });
      continue;
    }
    // Two-char operators
    const two = source.slice(i, i + 2);
    if (['>=', '<=', '==', '!=', '&&', '||'].includes(two)) {
      tokens.push({ kind: 'OP', value: two, line, col, length: 2 });
      i += 2;
      col += 2;
      continue;
    }
    if (ch === '(') { tokens.push({ kind: 'LPAREN', value: ch, line, col, length: 1 }); i++; col++; continue; }
    if (ch === ')') { tokens.push({ kind: 'RPAREN', value: ch, line, col, length: 1 }); i++; col++; continue; }
    if (ch === ',') { tokens.push({ kind: 'COMMA', value: ch, line, col, length: 1 }); i++; col++; continue; }
    if (ch === ';') { tokens.push({ kind: 'SEMI', value: ch, line, col, length: 1 }); i++; col++; continue; }
    if (ch === '?') { tokens.push({ kind: 'QMARK', value: ch, line, col, length: 1 }); i++; col++; continue; }
    if (ch === ':') { tokens.push({ kind: 'COLON', value: ch, line, col, length: 1 }); i++; col++; continue; }
    if (ch === '=') { tokens.push({ kind: 'EQ', value: ch, line, col, length: 1 }); i++; col++; continue; }
    if (['+', '-', '*', '/', '>', '<', '!'].includes(ch)) {
      tokens.push({ kind: 'OP', value: ch, line, col, length: 1 });
      i++;
      col++;
      continue;
    }

    errors.push({
      severity: 'error',
      gate: 'SYNTAX',
      code: 'ILLEGAL_CHAR',
      message: `非法字符 '${ch}'：受限 DSL 禁止任意 Python 语法、属性访问、引号或下标切片`,
      line,
      col,
      length: 1,
      suggestion: '仅允许使用白名单字段、算子、数值常量与四则/比较运算符',
    });
    i++;
    col++;
  }

  tokens.push({ kind: 'EOF', value: '', line, col, length: 1 });
  return { tokens, errors };
}

class Parser {
  private pos = 0;
  private tokens: Token[];
  public errors: CompilerDiagnostic[] = [];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  parseProgram(): Stmt[] {
    const stmts: Stmt[] = [];
    while (this.peek().kind !== 'EOF') {
      if (this.peek().kind === 'SEMI') {
        this.consume();
        continue;
      }
      const startTok = this.peek();
      if (startTok.kind === 'IDENT' && this.peek(1).kind === 'EQ') {
        const nameTok = this.consume();
        this.consume(); // '='
        const expr = this.parseTernary();
        stmts.push({
          target: nameTok.value,
          expr,
          span: { line: nameTok.line, col: nameTok.col, length: nameTok.length },
        });
      } else {
        const expr = this.parseTernary();
        stmts.push({
          target: null,
          expr,
          span: expr.span,
        });
      }
      if (this.peek().kind === 'SEMI') {
        this.consume();
      } else if (this.peek().kind !== 'EOF') {
        const unexpected = this.peek();
        this.errors.push({
          severity: 'error',
          gate: 'SYNTAX',
          code: 'EXPECTED_SEMICOLON',
          message: `在 '${unexpected.value}' 前缺少分号 ';' 或运算符`,
          line: unexpected.line,
          col: unexpected.col,
          length: unexpected.length,
          suggestion: '多行表达式中，中间变量赋值语句须以分号 ; 结尾',
        });
        break;
      }
    }
    return stmts;
  }

  private parseTernary(): AstExpr {
    const cond = this.parseLogicOr();
    if (this.peek().kind === 'QMARK') {
      this.consume();
      const thenBr = this.parseTernary();
      if (this.peek().kind !== 'COLON') {
        const t = this.peek();
        this.errors.push({
          severity: 'error',
          gate: 'SYNTAX',
          code: 'EXPECTED_COLON',
          message: "三元表达式缺少 ':' 分隔符",
          line: t.line,
          col: t.col,
          length: t.length,
        });
        return thenBr;
      }
      this.consume();
      const elseBr = this.parseTernary();
      return { kind: 'ternary', cond, thenBr, elseBr, span: cond.span };
    }
    return cond;
  }

  private parseLogicOr(): AstExpr {
    let left = this.parseLogicAnd();
    while (this.peek().kind === 'OP' && this.peek().value === '||') {
      const op = this.consume();
      const right = this.parseLogicAnd();
      left = { kind: 'binary', op: op.value, left, right, span: op };
    }
    return left;
  }

  private parseLogicAnd(): AstExpr {
    let left = this.parseComparison();
    while (this.peek().kind === 'OP' && this.peek().value === '&&') {
      const op = this.consume();
      const right = this.parseComparison();
      left = { kind: 'binary', op: op.value, left, right, span: op };
    }
    return left;
  }

  private parseComparison(): AstExpr {
    let left = this.parseAdditive();
    while (
      this.peek().kind === 'OP' &&
      ['>', '<', '>=', '<=', '==', '!='].includes(this.peek().value)
    ) {
      const op = this.consume();
      const right = this.parseAdditive();
      left = { kind: 'binary', op: op.value, left, right, span: op };
    }
    return left;
  }

  private parseAdditive(): AstExpr {
    let left = this.parseMultiplicative();
    while (this.peek().kind === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume();
      const right = this.parseMultiplicative();
      left = { kind: 'binary', op: op.value, left, right, span: op };
    }
    return left;
  }

  private parseMultiplicative(): AstExpr {
    let left = this.parseUnary();
    while (this.peek().kind === 'OP' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.consume();
      const right = this.parseUnary();
      left = { kind: 'binary', op: op.value, left, right, span: op };
    }
    return left;
  }

  private parseUnary(): AstExpr {
    if (this.peek().kind === 'OP' && (this.peek().value === '-' || this.peek().value === '!')) {
      const op = this.consume();
      const arg = this.parseUnary();
      return { kind: 'unary', op: op.value as '-' | '!', arg, span: op };
    }
    if (this.peek().kind === 'OP' && this.peek().value === '+') {
      this.consume();
      return this.parseUnary();
    }
    return this.parsePrimary();
  }

  private parsePrimary(): AstExpr {
    const tok = this.peek();
    if (tok.kind === 'NUMBER') {
      this.consume();
      return {
        kind: 'number',
        value: Number(tok.value),
        span: { line: tok.line, col: tok.col, length: tok.length },
      };
    }
    if (tok.kind === 'IDENT') {
      this.consume();
      if (this.peek().kind === 'LPAREN') {
        this.consume();
        const args: AstExpr[] = [];
        if (this.peek().kind !== 'RPAREN') {
          args.push(this.parseTernary());
          while (this.peek().kind === 'COMMA') {
            this.consume();
            args.push(this.parseTernary());
          }
        }
        if (this.peek().kind !== 'RPAREN') {
          const cur = this.peek();
          this.errors.push({
            severity: 'error',
            gate: 'SYNTAX',
            code: 'UNCLOSED_PAREN',
            message: `函数调用 '${tok.value}(...)' 缺少右括号 ')'`,
            line: cur.line,
            col: cur.col,
            length: cur.length,
          });
        } else {
          this.consume();
        }
        return {
          kind: 'call',
          fn: tok.value,
          args,
          span: { line: tok.line, col: tok.col, length: tok.length },
        };
      }
      return {
        kind: 'ident',
        name: tok.value,
        span: { line: tok.line, col: tok.col, length: tok.length },
      };
    }
    if (tok.kind === 'LPAREN') {
      this.consume();
      const inner = this.parseTernary();
      if (this.peek().kind !== 'RPAREN') {
        const cur = this.peek();
        this.errors.push({
          severity: 'error',
          gate: 'SYNTAX',
          code: 'UNCLOSED_PAREN',
          message: "括号表达式缺少右括号 ')'",
          line: cur.line,
          col: cur.col,
          length: cur.length,
        });
      } else {
        this.consume();
      }
      return inner;
    }

    this.errors.push({
      severity: 'error',
      gate: 'SYNTAX',
      code: 'UNEXPECTED_TOKEN',
      message: `意外的语法标记 '${tok.value || 'EOF'}'`,
      line: tok.line,
      col: tok.col,
      length: tok.length,
    });
    if (tok.kind !== 'EOF') this.consume();
    return { kind: 'number', value: 0, span: { line: tok.line, col: tok.col, length: 1 } };
  }
}

interface EvalMeta {
  sortType: SortType;
  clock: FieldClock;
  warmupDays: number;
  nodeId: string;
  stageIndex: number;
  stageKind: DagStageKind;
}

function quickHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `ast_${p1}${p2}`;
}

function isAnchorSensitive(s: SortType): boolean {
  return s === 'AdjPrice' || s === 'LogAdjPrice' || s === 'AdjVolume';
}

function exprKey(expr: AstExpr): string {
  switch (expr.kind) {
    case 'number':
      return `num:${expr.value}`;
    case 'ident':
      return `id:${expr.name}`;
    case 'unary':
      return `u:${expr.op}(${exprKey(expr.arg)})`;
    case 'binary':
      return `b:${expr.op}(${exprKey(expr.left)},${exprKey(expr.right)})`;
    case 'ternary':
      return `t:(${exprKey(expr.cond)}?${exprKey(expr.thenBr)}:${exprKey(expr.elseBr)})`;
    case 'call':
      return `c:${expr.fn}(${expr.args.map(exprKey).join(',')})`;
  }
}

function shortLabel(expr: AstExpr): string {
  switch (expr.kind) {
    case 'number':
      return String(expr.value);
    case 'ident':
      return expr.name;
    case 'unary':
      return `${expr.op}${shortLabel(expr.arg)}`;
    case 'binary':
      return `(${shortLabel(expr.left)} ${expr.op} ${shortLabel(expr.right)})`;
    case 'ternary':
      return `(${shortLabel(expr.cond)} ? ${shortLabel(expr.thenBr)} : ${shortLabel(expr.elseBr)})`;
    case 'call':
      return `${expr.fn}(${expr.args.map(shortLabel).join(', ')})`;
  }
}

export function compileMarketDsl(
  source: string,
  backtestStart = '2015-01-02',
  backtestEnd = '2026-11-25',
  fieldsCatalog: FieldSpec[] = [],
  blockedStaticFields: BlockedStaticField[] = []
): CompileResult {
  const fieldRegistryMap = new Map(fieldsCatalog.map((f) => [f.name, f]));
  const trimmed = source.trim();
  if (!trimmed) {
    return {
      ok: false,
      source,
      canonicalHash: 'ast_empty',
      diagnostics: [
        {
          severity: 'error',
          gate: 'SYNTAX',
          code: 'EMPTY_PROGRAM',
          message: '因子表达式为空，请输入至少一条有效 DSL 表达式',
          line: 1,
          col: 1,
          length: 1,
        },
      ],
      gateSummary: {
        whitelist: 'FAIL',
        causality: 'PASS',
        anchorInvariance: 'PASS',
        typeAndClock: 'PASS',
      },
      outputSort: null,
      effectiveClock: null,
      earliestExecution: null,
      warmupDays: 0,
      fieldsUsed: [],
      effectiveCoverageStart: null,
      effectiveCoverageEnd: null,
      dagNodes: [],
      dagStages: [],
      cseSavedNodes: 0,
      polarsPlanLines: [],
    };
  }

  const { tokens, errors: lexErrors } = tokenize(source);
  const parser = new Parser(tokens);
  const stmts = parser.parseProgram();
  const diagnostics: CompilerDiagnostic[] = [...lexErrors, ...parser.errors];

  const blockedMap = new Map(blockedStaticFields.map((b) => [b.name, b]));
  const env = new Map<string, EvalMeta>();
  const fieldsUsedMap = new Map<string, FieldSpec>();
  const dagNodeByKey = new Map<string, DagNode>();
  const dagNodes: DagNode[] = [];
  let cseSavedNodes = 0;

  const getOrCreateNode = (
    key: string,
    factory: () => Omit<DagNode, 'id' | 'cseReuseCount'>
  ): DagNode => {
    const existing = dagNodeByKey.get(key);
    if (existing) {
      existing.cseReuseCount += 1;
      cseSavedNodes += 1;
      return existing;
    }
    const spec = factory();
    const node: DagNode = {
      id: `n${dagNodes.length}`,
      ...spec,
      cseReuseCount: 0,
    };
    dagNodeByKey.set(key, node);
    dagNodes.push(node);
    return node;
  };

  const evaluate = (expr: AstExpr): EvalMeta => {
    const key = exprKey(expr);

    if (expr.kind === 'number') {
      return {
        sortType: 'Scalar',
        clock: 'PRE_OPEN_T',
        warmupDays: 0,
        nodeId: '',
        stageIndex: 0,
        stageKind: 'INPUT',
      };
    }

    if (expr.kind === 'ident') {
      if (env.has(expr.name)) {
        return env.get(expr.name)!;
      }
      if (blockedMap.has(expr.name)) {
        const b = blockedMap.get(expr.name)!;
        diagnostics.push({
          severity: 'error',
          gate: 'STATIC_FIREWALL',
          code: 'STATIC_SNAPSHOT_FORBIDDEN',
          message: `禁止引用静态快照表字段 '${expr.name}'（来源: ${b.sourceTable}）：${b.reason}`,
          ...expr.span,
          suggestion: '历史回测物理隔离当前静态表，请改用 PIT 日线或 ASOF 季报字段',
        });
        return {
          sortType: 'AnchorInvariant',
          clock: 'CLOSE_T',
          warmupDays: 0,
          nodeId: '',
          stageIndex: 0,
          stageKind: 'INPUT',
        };
      }
      const field = fieldRegistryMap.get(expr.name);
      if (!field) {
        diagnostics.push({
          severity: 'error',
          gate: 'WHITELIST',
          code: 'UNKNOWN_FIELD',
          message: `未知字段或未定义变量 '${expr.name}'（不在 US_Equity 白名单注册表中）`,
          ...expr.span,
          suggestion: '请在「01 数据契约与时点池」查看全部已注册白名单字段名',
        });
        return {
          sortType: 'AnchorInvariant',
          clock: 'CLOSE_T',
          warmupDays: 0,
          nodeId: '',
          stageIndex: 0,
          stageKind: 'INPUT',
        };
      }
      fieldsUsedMap.set(field.name, field);
      const node = getOrCreateNode(key, () => ({
        label: field.name,
        op: 'SCAN_COL',
        stageIndex: 0,
        stageKind: 'INPUT',
        sortType: field.sortType,
        clock: field.clock,
        warmupDays: 0,
        inputs: [],
        partitionKey: 'entity_id, date',
      }));
      return {
        sortType: field.sortType,
        clock: field.clock,
        warmupDays: 0,
        nodeId: node.id,
        stageIndex: 0,
        stageKind: 'INPUT',
      };
    }

    if (expr.kind === 'unary') {
      const inner = evaluate(expr.arg);
      if (inner.sortType === 'Category') {
        diagnostics.push({
          severity: 'error',
          gate: 'TYPE_SYSTEM',
          code: 'CATEGORY_ARITHMETIC',
          message: `Category 类型不可参与一元运算 '${expr.op}'`,
          ...expr.span,
        });
      }
      const outSort: SortType = expr.op === '!' ? 'Bool' : inner.sortType;
      const node = getOrCreateNode(key, () => ({
        label: shortLabel(expr),
        op: `UNARY(${expr.op})`,
        stageIndex: Math.max(1, inner.stageIndex),
        stageKind: 'EL',
        sortType: outSort,
        clock: inner.clock,
        warmupDays: inner.warmupDays,
        inputs: inner.nodeId ? [inner.nodeId] : [],
        partitionKey: 'row-wise',
      }));
      return {
        sortType: outSort,
        clock: inner.clock,
        warmupDays: inner.warmupDays,
        nodeId: node.id,
        stageIndex: node.stageIndex,
        stageKind: 'EL',
      };
    }

    if (expr.kind === 'binary') {
      if ((expr.op === '-' || expr.op === '/') && exprKey(expr.left) === exprKey(expr.right)) {
        diagnostics.push({
          severity: 'error',
          gate: 'WHITELIST',
          code: 'DEGENERATE_EXPRESSION',
          message: `退化子表达式拦截：左右操作数完全相同，'${expr.op}' 恒为常数（经排名会放大浮点噪声）`,
          ...expr.span,
        });
      }
      const l = evaluate(expr.left);
      const r = evaluate(expr.right);
      const clock = maxClock(l.clock, r.clock);
      const warmup = Math.max(l.warmupDays, r.warmupDays);

      if (l.sortType === 'Category' || r.sortType === 'Category') {
        diagnostics.push({
          severity: 'error',
          gate: 'TYPE_SYSTEM',
          code: 'CATEGORY_ARITHMETIC',
          message: `Category 分类字段（如 sic_code）不可参与二元运算 '${expr.op}'，仅允许用于 group_* 算子分组参数`,
          ...expr.span,
          suggestion: '请使用 group_neutralize(x, sic_code) 或 group_rank(x, sic_code)',
        });
      }

      let outSort: SortType = 'AnchorInvariant';
      const op = expr.op;

      if (['>', '<', '>=', '<=', '==', '!=', '&&', '||'].includes(op)) {
        if (
          (isAnchorSensitive(l.sortType) && r.sortType === 'Scalar') ||
          (isAnchorSensitive(r.sortType) && l.sortType === 'Scalar')
        ) {
          diagnostics.push({
            severity: 'error',
            gate: 'ANCHOR_INVARIANCE',
            code: 'ANCHOR_THRESHOLD_COMPARE',
            message: `禁止将前复权价格（${l.sortType}/${r.sortType}）与绝对常量阈值比较（未来拆股分红会改变历史阈值命中结果）`,
            ...expr.span,
            suggestion: '若需绝对股价阈值过滤（如 >= 5 美元），请使用未复权字段 raw_c',
          });
        }
        outSort = 'Bool';
      } else if (op === '+' || op === '-') {
        if (l.sortType === 'AdjPrice' && r.sortType === 'AdjPrice') {
          outSort = 'AdjPrice'; // Homogeneous degree 1 preserved! Still depends on tr_factor!
        } else if (l.sortType === 'LogAdjPrice' && r.sortType === 'LogAdjPrice' && op === '-') {
          outSort = 'AnchorInvariant'; // log(c*p1) - log(c*p2) = log(p1/p2) cancels anchor!
        } else if (
          (l.sortType === 'AdjPrice' && r.sortType === 'Scalar') ||
          (r.sortType === 'AdjPrice' && l.sortType === 'Scalar')
        ) {
          // Small epsilon like (ts_std(tr_c, 20) + 1e-8) allowed only as epsilon, otherwise warn/keep AdjPrice
          const scalarVal =
            expr.left.kind === 'number'
              ? Math.abs(expr.left.value)
              : expr.right.kind === 'number'
                ? Math.abs(expr.right.value)
                : 1;
          if (scalarVal > 1e-4) {
            diagnostics.push({
              severity: 'error',
              gate: 'ANCHOR_INVARIANCE',
              code: 'ANCHOR_ADDITIVE_SCALAR',
              message: `前复权价 AdjPrice 与非微小常量做 '${op}' 运算破坏齐次性，无法消去未来复权锚定`,
              ...expr.span,
              suggestion: '先做比率或对数收益率消除复权因子，再与常量运算',
            });
          }
          outSort = 'AdjPrice';
        } else if (isAnchorSensitive(l.sortType) || isAnchorSensitive(r.sortType)) {
          outSort = isAnchorSensitive(l.sortType) ? l.sortType : r.sortType;
        } else {
          outSort = 'AnchorInvariant';
        }
      } else if (op === '/') {
        if (l.sortType === 'AdjPrice' && r.sortType === 'AdjPrice') {
          outSort = 'AnchorInvariant'; // (k * p1) / (k * p2) = p1 / p2 -> CERTIFIED ANCHOR-INVARIANT!
        } else if (l.sortType === 'AdjVolume' && r.sortType === 'AdjVolume') {
          outSort = 'AnchorInvariant'; // (v1 / k) / (v2 / k) = v1 / v2 -> CERTIFIED!
        } else if (l.sortType === 'AdjPrice' && (r.sortType === 'Scalar' || r.sortType === 'AnchorInvariant')) {
          outSort = 'AdjPrice';
        } else if (l.sortType === 'AdjVolume' && (r.sortType === 'Scalar' || r.sortType === 'AnchorInvariant')) {
          outSort = 'AdjVolume';
        } else if (isAnchorSensitive(r.sortType)) {
          outSort = r.sortType;
        } else {
          outSort = 'AnchorInvariant';
        }
      } else if (op === '*') {
        if (
          (l.sortType === 'AdjPrice' && r.sortType === 'AdjVolume') ||
          (l.sortType === 'AdjVolume' && r.sortType === 'AdjPrice')
        ) {
          // tr_c * v has dividend factor still attached if split_factor != tr_factor!
          diagnostics.push({
            severity: 'warning',
            gate: 'ANCHOR_INVARIANCE',
            code: 'PRICE_VOL_PRODUCT_HINT',
            message: 'tr_c * v 中包含分红复权因子差异，建议直接使用预清洗的 dollar_vol 字段',
            ...expr.span,
            suggestion: '直接引用 dollar_vol（已防 raw_vw 坏点污染且锚定无关）',
          });
          outSort = 'AdjPrice';
        } else if (isAnchorSensitive(l.sortType) && isAnchorSensitive(r.sortType)) {
          outSort = l.sortType;
        } else if (isAnchorSensitive(l.sortType)) {
          outSort = l.sortType;
        } else if (isAnchorSensitive(r.sortType)) {
          outSort = r.sortType;
        } else {
          outSort = 'AnchorInvariant';
        }
      }

      const stageIdx = Math.max(1, l.stageIndex, r.stageIndex);
      const inputs = [l.nodeId, r.nodeId].filter(Boolean);
      const node = getOrCreateNode(key, () => ({
        label: shortLabel(expr),
        op: `BIN(${op})`,
        stageIndex: stageIdx,
        stageKind: 'EL',
        sortType: outSort,
        clock,
        warmupDays: warmup,
        inputs,
        partitionKey: 'row-wise',
      }));
      return {
        sortType: outSort,
        clock,
        warmupDays: warmup,
        nodeId: node.id,
        stageIndex: stageIdx,
        stageKind: 'EL',
      };
    }

    if (expr.kind === 'ternary') {
      const c = evaluate(expr.cond);
      const t = evaluate(expr.thenBr);
      const e = evaluate(expr.elseBr);
      const clock = maxClock(c.clock, maxClock(t.clock, e.clock));
      const warmup = Math.max(c.warmupDays, t.warmupDays, e.warmupDays);
      const outSort = isAnchorSensitive(t.sortType) ? t.sortType : e.sortType;
      const stageIdx = Math.max(1, c.stageIndex, t.stageIndex, e.stageIndex);
      const node = getOrCreateNode(key, () => ({
        label: shortLabel(expr),
        op: 'TERNARY',
        stageIndex: stageIdx,
        stageKind: 'EL',
        sortType: outSort,
        clock,
        warmupDays: warmup,
        inputs: [c.nodeId, t.nodeId, e.nodeId].filter(Boolean),
        partitionKey: 'row-wise',
      }));
      return {
        sortType: outSort,
        clock,
        warmupDays: warmup,
        nodeId: node.id,
        stageIndex: stageIdx,
        stageKind: 'EL',
      };
    }

    // Function Call
    const fnName = expr.fn.toLowerCase();
    const opDef = OPERATOR_REGISTRY[fnName];
    if (!opDef) {
      diagnostics.push({
        severity: 'error',
        gate: 'WHITELIST',
        code: 'UNKNOWN_OPERATOR',
        message: `未注册的算子 '${expr.fn}'（受限安全编译器仅允许白名单算子）`,
        ...expr.span,
        suggestion: '常用算子: ts_delay, ts_mean, ts_std, ts_sum, ts_rank, ts_corr, cs_rank, cs_zscore, group_neutralize',
      });
      return {
        sortType: 'AnchorInvariant',
        clock: 'CLOSE_T',
        warmupDays: 0,
        nodeId: '',
        stageIndex: 1,
        stageKind: 'EL',
      };
    }

    // Arity check
    const [minA, maxA] = Array.isArray(opDef.arity) ? opDef.arity : [opDef.arity, opDef.arity];
    if (expr.args.length < minA || expr.args.length > maxA) {
      diagnostics.push({
        severity: 'error',
        gate: 'TYPE_SYSTEM',
        code: 'ARITY_MISMATCH',
        message: `算子 '${fnName}' 期望 ${minA === maxA ? minA : `${minA}..${maxA}`} 个参数，实际传入 ${expr.args.length} 个`,
        ...expr.span,
      });
    }

    // Degenerate self-correlation / self-regression guard
    if (
      ['ts_corr', 'ts_corr_v2', 'ts_beta', 'ts_residual', 'cs_residual'].includes(fnName) &&
      expr.args.length >= 2 &&
      exprKey(expr.args[0]) === exprKey(expr.args[1])
    ) {
      diagnostics.push({
        severity: 'error',
        gate: 'WHITELIST',
        code: 'DEGENERATE_EXPRESSION',
        message: `退化表达式拦截：'${fnName}' 的两个输入操作数完全相同，结果恒为退化常数`,
        ...expr.span,
      });
    }

    // Gate 2: Causality check on window/lag parameter
    let addedWarmup = 0;
    if (opDef.windowArgIndex !== undefined && expr.args[opDef.windowArgIndex]) {
      const wArg = expr.args[opDef.windowArgIndex];
      let val: number | null = null;
      if (wArg.kind === 'number') {
        val = wArg.value;
      } else if (wArg.kind === 'unary' && wArg.op === '-' && wArg.arg.kind === 'number') {
        val = -wArg.arg.value;
      }
      if (val === null || !Number.isInteger(val)) {
        diagnostics.push({
          severity: 'error',
          gate: 'CAUSALITY',
          code: 'WINDOW_NOT_INT_LITERAL',
          message: `算子 '${fnName}' 的窗口/滞后参数必须为正整数常量，禁止动态表达式`,
          ...wArg.span,
          suggestion: '请输入 1 到 504 之间的正整数，例如 5、20、60',
        });
      } else if (val <= 0) {
        diagnostics.push({
          severity: 'error',
          gate: 'CAUSALITY',
          code: 'CAUSALITY_VIOLATION',
          message: `检测到前视未来函数！'${fnName}' 的滞后/窗口参数 d=${val} <= 0，严格禁止向未来取值`,
          ...wArg.span,
          suggestion: '所有时间序列算子窗口严格闭合于 [t-d+1, t]，d 必须为正整数 (1..504)',
        });
      } else if (opDef.minWindow && val < opDef.minWindow) {
        diagnostics.push({
          severity: 'error',
          gate: 'CAUSALITY',
          code: 'WINDOW_TOO_SMALL',
          message: `算子 '${fnName}' 的窗口 d=${val} 小于最小要求 ${opDef.minWindow}`,
          ...wArg.span,
        });
      } else if (val > 504) {
        diagnostics.push({
          severity: 'error',
          gate: 'CAUSALITY',
          code: 'WINDOW_EXCEEDS_MAX',
          message: `窗口 d=${val} 超出最大上限 504 个交易日（约 2 年）`,
          ...wArg.span,
        });
      } else {
        addedWarmup = ['ts_delay', 'delay', 'ts_delta', 'ts_pct_change', 'returns'].includes(fnName)
          ? val
          : val - 1;
      }
    }

    // Scalar bounds check (e.g. ts_quantile q in [0,1], winsor_mad threshold in (0,20])
    if (opDef.scalarArgIndex !== undefined && expr.args[opDef.scalarArgIndex]) {
      const sArg = expr.args[opDef.scalarArgIndex];
      const sv =
        sArg.kind === 'number'
          ? sArg.value
          : sArg.kind === 'unary' && sArg.op === '-' && sArg.arg.kind === 'number'
            ? -sArg.arg.value
            : null;
      if (sv === null || !Number.isFinite(sv)) {
        diagnostics.push({
          severity: 'error',
          gate: 'TYPE_SYSTEM',
          code: 'SCALAR_LITERAL_REQUIRED',
          message: `算子 '${fnName}' 的第 ${opDef.scalarArgIndex + 1} 个参数必须是有限数值常量`,
          ...sArg.span,
        });
      } else if (opDef.scalarBounds && (sv < opDef.scalarBounds[0] || sv > opDef.scalarBounds[1])) {
        diagnostics.push({
          severity: 'error',
          gate: 'TYPE_SYSTEM',
          code: 'SCALAR_OUT_OF_RANGE',
          message: `算子 '${fnName}' 的参数值 ${sv} 超出允许范围 [${opDef.scalarBounds[0]}, ${opDef.scalarBounds[1]}]`,
          ...sArg.span,
        });
      }
    }

    const argMetas = expr.args.map((a, idx) => {
      if (idx === opDef.windowArgIndex || idx === opDef.scalarArgIndex) {
        return {
          sortType: 'Scalar' as SortType,
          clock: 'PRE_OPEN_T' as FieldClock,
          warmupDays: 0,
          nodeId: '',
          stageIndex: 0,
          stageKind: 'INPUT' as DagStageKind,
        };
      }
      return evaluate(a);
    });

    // Gate 4: Group argument validation (Category column OR discrete Bool expression)
    if (opDef.groupArgIndex !== undefined && argMetas[opDef.groupArgIndex]) {
      const gMeta = argMetas[opDef.groupArgIndex];
      if (gMeta.sortType !== 'Category' && gMeta.sortType !== 'Bool') {
        diagnostics.push({
          severity: 'error',
          gate: 'TYPE_SYSTEM',
          code: 'EXPECTED_CATEGORY_OR_BOOL_GROUP',
          message: `算子 '${fnName}' 的第 ${opDef.groupArgIndex + 1} 个分组参数必须是 Category 字段（如 sic_code）或离散布尔条件（如 gt(x, 0)），当前类型为 ${gMeta.sortType}`,
          ...expr.args[opDef.groupArgIndex].span,
        });
      }
    } else {
      argMetas.forEach((m, idx) => {
        if (m.sortType === 'Category') {
          diagnostics.push({
            severity: 'error',
            gate: 'TYPE_SYSTEM',
            code: 'UNEXPECTED_CATEGORY_ARG',
            message: `算子 '${fnName}' 不可接受 Category 类型作为数值参数`,
            ...expr.args[idx].span,
          });
        }
      });
    }

    const primary = argMetas[0] ?? {
      sortType: 'AnchorInvariant' as SortType,
      clock: 'PRE_OPEN_T' as FieldClock,
      warmupDays: 0,
      nodeId: '',
      stageIndex: 0,
      stageKind: 'INPUT' as DagStageKind,
    };

    let outSort: SortType = primary.sortType;

    // Gate 3: Adjustment-Anchor Invariance rules (arXiv:2611.07751)
    if (opDef.anchorBehavior === 'CANCEL_TO_INVARIANT') {
      outSort = 'AnchorInvariant';
    } else if (opDef.anchorBehavior === 'BOOL_OUT') {
      if (
        argMetas.length >= 2 &&
        ((isAnchorSensitive(argMetas[0].sortType) && argMetas[1].sortType === 'Scalar') ||
          (isAnchorSensitive(argMetas[1].sortType) && argMetas[0].sortType === 'Scalar'))
      ) {
        diagnostics.push({
          severity: 'error',
          gate: 'ANCHOR_INVARIANCE',
          code: 'ANCHOR_THRESHOLD_COMPARE',
          message: `禁止用 '${fnName}' 将前复权价与绝对常量阈值比较（请使用未复权 raw_c）`,
          ...expr.span,
        });
      }
      outSort = 'Bool';
    } else if (opDef.anchorBehavior === 'LOG_SHIFT') {
      outSort = primary.sortType === 'AdjPrice' ? 'LogAdjPrice' : 'AnchorInvariant';
    } else if (opDef.anchorBehavior === 'PAIRWISE_CORR') {
      outSort = 'AnchorInvariant';
    } else if (opDef.anchorBehavior === 'PRESERVE_SECOND') {
      const b1 = argMetas[1]?.sortType ?? 'AnchorInvariant';
      const b2 = argMetas[2]?.sortType ?? 'AnchorInvariant';
      outSort = isAnchorSensitive(b1) ? b1 : isAnchorSensitive(b2) ? b2 : 'AnchorInvariant';
    } else if (opDef.anchorBehavior === 'PRESERVE') {
      if (fnName === 'ts_delta' && primary.sortType === 'LogAdjPrice') {
        outSort = 'AnchorInvariant';
      } else {
        outSort = primary.sortType;
      }
    } else if (opDef.anchorBehavior === 'REQUIRE_INVARIANT') {
      const checkMetas = argMetas.filter(
        (_, idx) =>
          idx !== opDef.windowArgIndex &&
          idx !== opDef.groupArgIndex &&
          idx !== opDef.scalarArgIndex
      );
      for (const cm of checkMetas) {
        if (isAnchorSensitive(cm.sortType)) {
          diagnostics.push({
            severity: 'error',
            gate: 'ANCHOR_INVARIANCE',
            code: 'ANCHOR_LEAKAGE_ERROR',
            message: `复权锚定泄漏拦截（arXiv:2611.07751）：未消去未来复权因子的 ${cm.sortType} 禁止进入 '${fnName}'！前复权价 tr_* 锚定至 epoch_end，包含未来拆股与分红信息`,
            ...expr.span,
            suggestion:
              cm.sortType === 'AdjPrice'
                ? '请先用 returns(tr_c, 20)、log(tr_c / ts_delay(tr_c, 1))、ts_drawdown 或 ts_robust_zscore 消去锚定，或改用 raw_c'
                : '请先做比率（如 v / ts_mean(v, 20)）或直接改用 dollar_vol',
          });
          break;
        }
      }
      outSort = 'AnchorInvariant';
    }

    const clock = argMetas.reduce<FieldClock>((acc, m) => maxClock(acc, m.clock), 'PRE_OPEN_T');
    const maxInputWarmup = argMetas.reduce((acc, m) => Math.max(acc, m.warmupDays), 0);
    const totalWarmup = maxInputWarmup + addedWarmup;

    // Determine execution stage boundary (auto-materialize when crossing TS <-> CS/GROUP)
    let stageIdx = 1;
    for (const m of argMetas) {
      if (!m.nodeId) continue;
      if (opDef.stage === 'EL') {
        stageIdx = Math.max(stageIdx, m.stageIndex);
      } else if (m.stageKind === 'INPUT' || m.stageKind === 'EL') {
        stageIdx = Math.max(stageIdx, Math.max(1, m.stageIndex));
      } else if (m.stageKind === opDef.stage) {
        // Nested same-axis window still needs separate materialization in Polars if window-inside-window
        stageIdx = Math.max(stageIdx, m.stageIndex + 1);
      } else {
        // Crossing TS -> CS or CS -> TS or TS -> GROUP forces explicit stage barrier!
        stageIdx = Math.max(stageIdx, m.stageIndex + 1);
      }
    }

    const partitionKey =
      opDef.stage === 'TS'
        ? 'entity_id (order by date)'
        : opDef.stage === 'CS'
          ? 'date [universe_mask]'
          : opDef.stage === 'GROUP'
            ? `date, ${expr.args[1]?.kind === 'ident' ? expr.args[1].name : 'group'} [universe_mask]`
            : 'row-wise';

    const node = getOrCreateNode(key, () => ({
      label: shortLabel(expr),
      op: fnName,
      stageIndex: stageIdx,
      stageKind: opDef.stage,
      sortType: outSort,
      clock,
      warmupDays: totalWarmup,
      inputs: argMetas.map((m) => m.nodeId).filter(Boolean),
      partitionKey,
    }));

    return {
      sortType: outSort,
      clock,
      warmupDays: totalWarmup,
      nodeId: node.id,
      stageIndex: stageIdx,
      stageKind: opDef.stage,
    };
  };

  let lastMeta: EvalMeta | null = null;
  for (const stmt of stmts) {
    const meta = evaluate(stmt.expr);
    if (stmt.target) {
      if (fieldRegistryMap.has(stmt.target)) {
        diagnostics.push({
          severity: 'warning',
          gate: 'WHITELIST',
          code: 'SHADOWS_DATA_FIELD',
          message: `局部变量 '${stmt.target}' 与原始数据字段重名，建议改名以避免歧义`,
          ...stmt.span,
        });
      }
      env.set(stmt.target, meta);
    }
    lastMeta = meta;
  }

  // Final output must be AnchorInvariant (or Bool) and cannot be raw AdjPrice / Category
  if (lastMeta) {
    if (isAnchorSensitive(lastMeta.sortType)) {
      diagnostics.push({
        severity: 'error',
        gate: 'ANCHOR_INVARIANCE',
        code: 'OUTPUT_NOT_ANCHOR_INVARIANT',
        message: `最终输出信号类型为 ${lastMeta.sortType}，尚未消去未来复权锚定因子！横截面因子输出必须认证为 AnchorInvariant`,
        line: stmts[stmts.length - 1]?.span.line ?? 1,
        col: stmts[stmts.length - 1]?.span.col ?? 1,
        length: 1,
        suggestion: '请用比率、对数差分、ts_zscore/ts_rank 消去复权缩放后再输出',
      });
    } else if (lastMeta.sortType === 'Category') {
      diagnostics.push({
        severity: 'error',
        gate: 'TYPE_SYSTEM',
        code: 'OUTPUT_IS_CATEGORY',
        message: '最终输出信号不能是 Category 分类类型，必须是数值型信号',
        line: stmts[stmts.length - 1]?.span.line ?? 1,
        col: stmts[stmts.length - 1]?.span.col ?? 1,
        length: 1,
      });
    }
  }

  // Coverage boundary warnings against selected backtest window
  const fieldsUsed = Array.from(fieldsUsedMap.values());
  let effectiveCoverageStart: string | null = '2003-09-10';
  let effectiveCoverageEnd: string | null = '2026-11-25';

  for (const f of fieldsUsed) {
    if (effectiveCoverageStart && f.coverageStart > effectiveCoverageStart) {
      effectiveCoverageStart = f.coverageStart;
    }
    if (f.coverageEnd && effectiveCoverageEnd && f.coverageEnd < effectiveCoverageEnd) {
      effectiveCoverageEnd = f.coverageEnd;
    }
    if (f.coverageStart > backtestStart) {
      diagnostics.push({
        severity: 'warning',
        gate: 'COVERAGE',
        code: 'COVERAGE_START_BOUNDARY',
        message: `字段 '${f.name}' 有效起始日为 ${f.coverageStart}（晚于回测起点 ${backtestStart}），此前区间将安全置为 NULL`,
        line: 1,
        col: 1,
        length: 1,
        suggestion: `建议将回测起点调整至 ${f.coverageStart} 之后，或检查缺失覆盖率`,
      });
    }
    if (f.coverageEnd && f.coverageEnd < backtestEnd) {
      diagnostics.push({
        severity: 'warning',
        gate: 'COVERAGE',
        code: 'COVERAGE_END_BOUNDARY',
        message: `字段 '${f.name}' 覆盖截止于 ${f.coverageEnd}（早于回测终点 ${backtestEnd}），此后数据不可用`,
        line: 1,
        col: 1,
        length: 1,
        suggestion: `历史季报 financials_v2 仅覆盖至 2020-04-04，请将研究区间截止日设为 <= ${f.coverageEnd}`,
      });
    }
  }

  // Group DAG nodes by stageIndex
  const stageMap = new Map<number, DagNode[]>();
  for (const n of dagNodes) {
    const arr = stageMap.get(n.stageIndex) ?? [];
    arr.push(n);
    stageMap.set(n.stageIndex, arr);
  }
  const dagStages: DagStage[] = Array.from(stageMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([stageIndex, nodes]) => {
      const primaryKind =
        nodes.find((n) => n.stageKind === 'GROUP' || n.stageKind === 'CS' || n.stageKind === 'TS')
          ?.stageKind ?? nodes[0].stageKind;
      return {
        stageIndex,
        kind: primaryKind,
        partitionKey: nodes[0].partitionKey,
        universeScoped: primaryKind === 'CS' || primaryKind === 'GROUP',
        nodes,
      };
    });

  // Add synthetic OUTPUT stage
  if (lastMeta && lastMeta.nodeId) {
    const outStageIdx = (dagStages[dagStages.length - 1]?.stageIndex ?? 0) + 1;
    const outNode: DagNode = {
      id: `n_out`,
      label: 'SIGNAL_OUT',
      op: 'EMIT_SIGNAL',
      stageIndex: outStageIdx,
      stageKind: 'OUTPUT',
      sortType: lastMeta.sortType,
      clock: lastMeta.clock,
      warmupDays: lastMeta.warmupDays,
      inputs: [lastMeta.nodeId],
      partitionKey: 'date, entity_id [universe_mask]',
      cseReuseCount: 0,
    };
    dagNodes.push(outNode);
    dagStages.push({
      stageIndex: outStageIdx,
      kind: 'OUTPUT',
      partitionKey: 'date, entity_id [universe_mask]',
      universeScoped: true,
      nodes: [outNode],
    });
  }

  // Generate readable Polars LazyFrame execution plan preview
  const polarsPlanLines: string[] = [
    `# DuckDB Read-Only Arrow Scan (auto warmup lookback = ${lastMeta?.warmupDays ?? 0} trading days)`,
    `lf = scan_pit_panel(cols=[${fieldsUsed.map((f) => `'${f.name}'`).join(', ')}], warmup_days=${lastMeta?.warmupDays ?? 0})`,
  ];
  for (const stage of dagStages) {
    if (stage.kind === 'INPUT' || stage.kind === 'OUTPUT') continue;
    const scopeNote = stage.universeScoped ? '  # universe_mask applied before CS/GROUP' : '';
    polarsPlanLines.push(
      `# Stage ${stage.stageIndex} [${stage.kind}] partition_by=(${stage.partitionKey})${scopeNote}`
    );
    for (const node of stage.nodes) {
      polarsPlanLines.push(
        `lf = lf.with_columns(${node.op}(...).alias("${node.id}"))  # ${node.sortType}${node.cseReuseCount > 0 ? ` [CSE x${node.cseReuseCount + 1}]` : ''}`
      );
    }
  }
  polarsPlanLines.push(`lf = lf.select(["date", "entity_id", pl.col("${lastMeta?.nodeId ?? 'n0'}").alias("signal")]).filter(pl.col("in_universe"))`);

  const hasErrorIn = (gates: DiagnosticGate[]) =>
    diagnostics.some((d) => d.severity === 'error' && gates.includes(d.gate));

  const gateSummary = {
    whitelist: hasErrorIn(['SYNTAX', 'WHITELIST', 'STATIC_FIREWALL']) ? ('FAIL' as const) : ('PASS' as const),
    causality: hasErrorIn(['CAUSALITY']) ? ('FAIL' as const) : ('PASS' as const),
    anchorInvariance: hasErrorIn(['ANCHOR_INVARIANCE']) ? ('FAIL' as const) : ('PASS' as const),
    typeAndClock: hasErrorIn(['TYPE_SYSTEM']) ? ('FAIL' as const) : ('PASS' as const),
  };

  const ok = !diagnostics.some((d) => d.severity === 'error');
  const effectiveClock = lastMeta?.clock ?? null;
  const earliestExecution =
    effectiveClock === 'PRE_OPEN_T'
      ? 'T Open (tr_o[t]) — 盘前已披露'
      : effectiveClock === 'OPEN_T'
        ? 'T Safe-VWAP / T Close（盘中开盘后）'
        : effectiveClock === 'CLOSE_T'
          ? 'T+1 Open (tr_o[t+1]) 或 T+1 Safe-VWAP（严格禁止 T 日同收盘建仓）'
          : null;

  return {
    ok,
    source,
    canonicalHash: quickHash(trimmed.replace(/\s+/g, '')),
    diagnostics,
    gateSummary,
    outputSort: lastMeta?.sortType ?? null,
    effectiveClock,
    earliestExecution,
    warmupDays: lastMeta?.warmupDays ?? 0,
    fieldsUsed,
    effectiveCoverageStart,
    effectiveCoverageEnd,
    dagNodes,
    dagStages,
    cseSavedNodes,
    polarsPlanLines,
  };
}

// ---------------------------------------------------------------------------
// Restricted Account Risk DSL Validator (for Module D in Trading System Lab)
// ---------------------------------------------------------------------------

export const ACCOUNT_RISK_VARS: Record<string, string> = {
  acct_dd: '账户当前高水位回撤（<= 0，如 -0.10 表示回撤 10%）',
  acct_hwm_days: '距历史净值高水位的交易日数',
  acct_vol_20d: '账户过去 20 日年化实现波动率',
  acct_vol_60d: '账户过去 60 日年化实现波动率',
  acct_gross_lev: '当前总杠杆倍数',
  acct_net_exp: '当前净敞口比例',
  acct_cash_ratio: '当前现金占总权益比例',
  regime_yield_spread: '当日已对齐美债利差 (yield_10_year - yield_3_month)',
  regime_mkt_vol: '当日池内横截面市场实现波动率',
  regime_cpi_yoy: '按 cpi_available_date 滞后对齐的 CPI 同比',
  regime_vix: '当日 CBOE VIX 隐含波动率收盘',
};

const ACCOUNT_RISK_FUNCS = new Set(['if', 'where', 'clip', 'min', 'max', 'abs', 'smooth_step']);

export function compileAccountRiskDsl(source: string): AccountDslCompileResult {
  const trimmed = source.trim();
  const diagnostics: CompilerDiagnostic[] = [];
  const referenced = new Set<string>();

  if (!trimmed) {
    return {
      ok: false,
      diagnostics: [
        {
          severity: 'error',
          gate: 'SYNTAX',
          code: 'EMPTY_RISK_DSL',
          message: '账户风控表达式不能为空（返回目标总杠杆缩放系数，范围建议 [0, 1.5]）',
          line: 1,
          col: 1,
          length: 1,
        },
      ],
      referencedVars: [],
      normalizedExpr: '',
    };
  }

  const { tokens, errors: lexErrors } = tokenize(trimmed);
  diagnostics.push(...lexErrors);

  // Check balanced parens & whitelisted identifiers / functions
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === 'LPAREN') depth++;
    if (t.kind === 'RPAREN') depth--;
    if (depth < 0) {
      diagnostics.push({
        severity: 'error',
        gate: 'SYNTAX',
        code: 'UNBALANCED_PAREN',
        message: "多余的右括号 ')'",
        line: t.line,
        col: t.col,
        length: 1,
      });
      break;
    }
    if (t.kind === 'IDENT') {
      const next = tokens[i + 1];
      if (next && next.kind === 'LPAREN') {
        if (!ACCOUNT_RISK_FUNCS.has(t.value)) {
          diagnostics.push({
            severity: 'error',
            gate: 'WHITELIST',
            code: 'FORBIDDEN_RISK_FUNC',
            message: `账户风控 DSL 禁止函数 '${t.value}'，仅允许: ${Array.from(ACCOUNT_RISK_FUNCS).join(', ')}`,
            line: t.line,
            col: t.col,
            length: t.length,
          });
        }
      } else {
        if (t.value in ACCOUNT_RISK_VARS) {
          referenced.add(t.value);
        } else {
          const looksFuture = /future|next|lead|t_plus|forward|label/i.test(t.value);
          diagnostics.push({
            severity: 'error',
            gate: looksFuture ? 'CAUSALITY' : 'WHITELIST',
            code: looksFuture ? 'FUTURE_STATE_FORBIDDEN' : 'UNKNOWN_ACCOUNT_VAR',
            message: looksFuture
              ? `严格禁止在账户风控层引用未来变量 '${t.value}'！仅允许读取 t 日盘后冻结的 AccountState`
              : `未知账户状态变量 '${t.value}'`,
            line: t.line,
            col: t.col,
            length: t.length,
            suggestion: `可用变量: ${Object.keys(ACCOUNT_RISK_VARS).slice(0, 6).join(', ')} 等`,
          });
        }
      }
    }
  }
  if (depth > 0) {
    diagnostics.push({
      severity: 'error',
      gate: 'SYNTAX',
      code: 'UNCLOSED_PAREN',
      message: `缺少 ${depth} 个右括号 ')'`,
      line: 1,
      col: 1,
      length: 1,
    });
  }

  return {
    ok: !diagnostics.some((d) => d.severity === 'error'),
    diagnostics,
    referencedVars: Array.from(referenced),
    normalizedExpr: trimmed.replace(/\s+/g, ' '),
  };
}
