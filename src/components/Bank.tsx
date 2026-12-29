import { useState } from 'react'
import { AmountPick } from './AmountPick'
import { MIN_SCORE, PRIVATE_BANK, bankLimit, bankLoan, bankManaged, bankProblem, bankRate, callLevel, creditLabel, creditOf, creditPremium, lenderName, relationshipDiscount } from '../game/credit'
import { netWorth } from '../game/money'
import { fmtMoney } from '../game/util'
import { compact, pct, type ScreenProps } from './format'
import { Bar, Btn } from './ui'

const AMOUNTS = [1_000_000, 10_000_000, 100_000_000, 1_000_000_000]

export function PrivateBank(props: ScreenProps) {
  const { game } = props
  const c = creditOf(game)
  const worth = netWorth(game)
  const loan = bankLoan(game)
  const limit = bankLimit(game)
  const problem = bankProblem(game, worth)
  const room = Math.max(0, limit - (loan?.balance ?? 0))
  const [amount, setAmount] = useState(AMOUNTS[1])
  const premium = creditPremium(game)
  return (
    <>
      <h4>Credit score</h4>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Score</span>
          <strong>
            {game.character.age < 18 ? '-' : c.score} {game.character.age >= 18 && <span className="muted small">{creditLabel(c.score)}</span>}
          </strong>
          <Bar value={((c.score - 300) / 550) * 100} />
        </div>
        <div>
          <span className="muted small">Loan rates</span>
          <strong>{premium === 0 ? 'Standard' : premium < 0 ? `${pct(-premium)} off` : `+${pct(premium)}`}</strong>
        </div>
        <div>
          <span className="muted small">Years behind on bills</span>
          <strong>{c.missed}</strong>
        </div>
        <div>
          <span className="muted small">Last missed</span>
          <strong>{c.lastMissed === null ? 'Never' : `Age ${c.lastMissed}`}</strong>
        </div>
      </div>
      <p className="muted small">
        Your score sets the rate on mortgages, car loans, business loans and margin. It drops when you can't pay your bills, go bankrupt, lose a home or borrow too
        much, and climbs as you pay on time. Below {MIN_SCORE}, banks won't lend at all.
      </p>

      <h4>Private bank</h4>
      <p className="small">
        Buy, borrow, die: the very rich don't sell their stocks, they borrow against them. There's no sale, so there's no capital gains tax, and the interest just
        builds up on the loan. When you die your heirs get the stocks at today's price, so the gains are never taxed. The catch: if the market falls far enough,
        the bank sells your stocks to cover the loan.
      </p>
      <p className="small">
        Lender: <strong>{lenderName(game)}</strong>
        {bankManaged(game) > 0
          ? ` · manages ${compact(bankManaged(game))} for you${relationshipDiscount(game) > 0 ? `, so it lends ${(relationshipDiscount(game) * 100).toFixed(2)} points cheaper` : ' (from $10M managed, it lends cheaper)'}`
          : ' · have a private bank manage your money and the same bank lends to you, cheaper the more it manages'}
      </p>
      {problem ? (
        <p className="muted small">{problem}</p>
      ) : (
        <>
          <div className="ratio-grid">
            <div>
              <span className="muted small">Borrowed</span>
              <strong>{fmtMoney(loan?.balance ?? 0)}</strong>
            </div>
            <div>
              <span className="muted small">Rate</span>
              <strong>{(bankRate(game) * 100).toFixed(1)}%</strong>
            </div>
            <div>
              <span className="muted small">You can borrow up to</span>
              <strong>{fmtMoney(limit)}</strong>
            </div>
            <div>
              <span className="muted small">Bank sells if the loan passes</span>
              <strong>{compact(callLevel(game))}</strong>
            </div>
          </div>
          <p className="muted small">
            You can borrow {pct(PRIVATE_BANK.stockLtv)} of your stocks, bonds and managed money, {pct(PRIVATE_BANK.companyLtv)} of your shares in your own public companies, and {pct(PRIVATE_BANK.artLtv)} of your art. If the bank has to sell, it sells your other stocks first and your own company's shares last.
          </p>
          <div className="button-wrap">
            <AmountPick amounts={AMOUNTS} value={amount} onChange={setAmount} />
            <Btn {...props} action={{ type: 'pb_borrow', amount }} disabled={amount > room} primary>
              Borrow {compact(amount)}
            </Btn>
            {room > 0 && room < amount && (
              <Btn {...props} action={{ type: 'pb_borrow', amount: room }}>
                Borrow the max ({compact(room)})
              </Btn>
            )}
            {loan && (
              <Btn {...props} action={{ type: 'pb_repay', amount: 'all' }} disabled={game.money <= 0}>
                Pay back {game.money >= loan.balance ? 'all' : compact(Math.max(0, game.money))}
              </Btn>
            )}
          </div>
        </>
      )}
    </>
  )
}
