import { Award, CircleDot, Compass, Flame, Gauge, Scan, Sparkles } from 'lucide-react';
import { BRANCH_META } from '@/data/branches';
import { CELESTIAL_BY_ID } from '@/data/celestial';
import { useAppStore } from '@/store/useAppStore';

export function RecordsTab() {
  const logbook = useAppStore((s) => s.logbook);

  const earthRecords = logbook['earth-iss']?.records ?? {};
  const moonRecords = logbook['moon']?.records ?? {};
  const sunRecords = logbook['sun']?.records ?? {};
  const marsRecords = logbook['mars']?.records ?? {};

  const cards = [
    {
      id: 'earth',
      bodyId: 'earth-iss',
      branch: BRANCH_META.rocketry,
      icon: <Gauge size={24} className="text-[#38D9F5]" />,
      title: 'Высота и скорость орбиты',
      value:
        earthRecords.maxAltitudeKm !== undefined
          ? `${earthRecords.maxAltitudeKm} км`
          : earthRecords.maxSpeedKms !== undefined
            ? `${earthRecords.maxSpeedKms} км/с`
            : 'Ещё впереди',
      sub:
        logbook['earth-iss']?.earnedStampIds.includes('earth-iss_core')
          ? 'Дрон «Проба-1» вышел к МКС'
          : 'Запусти пробу в лаборатории Земли',
    },
    {
      id: 'moon',
      bodyId: 'moon',
      branch: BRANCH_META.physics,
      icon: <CircleDot size={24} className="text-[#2EE6A6]" />,
      title: 'Самый большой кратер',
      value:
        moonRecords.maxCraterKm !== undefined
          ? `${moonRecords.maxCraterKm} км`
          : moonRecords.cratersCount !== undefined
            ? `${moonRecords.cratersCount} шт.`
            : 'Ещё впереди',
      sub:
        logbook['moon']?.earnedStampIds.includes('moon_b1')
          ? 'Опыт с пером и молотком проверен'
          : 'Проверь симулятор кратеров на Луне',
    },
    {
      id: 'sun',
      bodyId: 'sun',
      branch: BRANCH_META.deep_space,
      icon: <Flame size={24} className="text-[#FFB84D]" />,
      title: 'Зона жизни найдена',
      value:
        sunRecords.habitableZoneFound ||
        logbook['sun']?.earnedStampIds.includes('sun_core')
          ? 'Найдена!'
          : 'Ещё впереди',
      sub:
        logbook['sun']?.inspectedLayerIds.length
          ? `Изучено слоёв: ${logbook['sun'].inspectedLayerIds.length}/${CELESTIAL_BY_ID['sun'].cutawayLayers.length}`
          : 'Поищи уютную орбиту у Солнца',
    },
    {
      id: 'mars',
      bodyId: 'mars',
      branch: BRANCH_META.planets,
      icon: <Scan size={24} className="text-[#FF8266]" />,
      title: 'Просканировано камней',
      value:
        marsRecords.scannedRocksCount !== undefined
          ? `${marsRecords.scannedRocksCount} шт.`
          : logbook['mars']?.earnedStampIds.includes('mars_core')
            ? 'Вода найдена'
            : 'Ещё впереди',
      sub:
        logbook['mars']?.earnedStampIds.includes('mars_b2')
          ? 'Марсоход бережно переждал бурю'
          : 'Проведи разведку в кратере Езеро',
    },
  ];

  const totalLayers = Object.values(logbook).reduce(
    (acc, entry) => acc + entry.inspectedLayerIds.length,
    0
  );
  const totalWhatIf = Object.values(logbook).reduce(
    (acc, entry) => acc + entry.discoveredWhatIfIds.length,
    0
  );

  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="grid flex-1 grid-cols-2 gap-4">
        {cards.map((card) => (
          <div
            key={card.id}
            className="cockpit-tile flex flex-col justify-between gap-3 rounded-[22px] p-5"
            style={{ borderColor: `${card.branch.colorHex}45` }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-[48px] w-[48px] items-center justify-center rounded-[14px]"
                  style={{ backgroundColor: card.branch.badgeBg }}
                >
                  {card.icon}
                </span>
                <div className="font-display text-[17px] font-bold text-[#F4F7FC]">
                  {card.title}
                </div>
              </div>
              <Compass size={18} className="text-[#8FA2C4]" />
            </div>

            <div
              className="tabular-nums font-display text-[32px] font-bold leading-none"
              style={{ color: card.branch.colorHex }}
            >
              {card.value}
            </div>

            <div className="text-[14px] font-medium text-[#B8C6E0]">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Personal Explorer Summary — zero global leaderboards */}
      <div className="cockpit-tile flex items-center justify-between gap-4 rounded-[20px] px-5 py-3.5">
        <div className="flex items-center gap-2.5 text-[15px] font-bold text-[#F4F7FC]">
          <Sparkles size={20} className="text-[#FFD166]" />
          <span>Твои личные открытия — без гонок и чужих таблиц!</span>
        </div>
        <div className="flex items-center gap-4 text-[15px] font-bold text-[#B8C6E0]">
          <span className="tabular-nums inline-flex items-center gap-1.5">
            <Award size={17} className="text-[#38D9F5]" />
            Слоёв: {totalLayers}
          </span>
          <span className="tabular-nums inline-flex items-center gap-1.5">
            <Sparkles size={17} className="text-[#2EE6A6]" />
            «А что если»: {totalWhatIf}
          </span>
        </div>
      </div>
    </div>
  );
}
