import { Card } from '../../aof-tournament/ui/Card';

/** タイトルロゴ。3 枚のボードを選ぶイメージで、カードが扇状に並ぶ。 */
export function Logo() {
  return (
    <div className="amu-logo" role="img" aria-label="Amu Poker">
      <span className="amu-logo__cards" aria-hidden="true">
        <Card card="As" size="md" className="amu-logo__c0" />
        <Card card="Kh" size="md" className="amu-logo__c1" />
        <Card card="Qd" size="md" className="amu-logo__c2" />
      </span>
      <span className="amu-logo__text" aria-hidden="true">
        AMU <em>POKER</em>
      </span>
    </div>
  );
}
