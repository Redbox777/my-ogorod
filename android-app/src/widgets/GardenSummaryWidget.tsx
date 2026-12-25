import { Column, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

type GardenSummaryProps = {
  bedCount: number;
  plantingCount: number;
  noteCount: number;
  language: 'ru' | 'en';
};

const GardenSummaryWidget = (props: GardenSummaryProps) => {
  'widget';
  const russian = props.language === 'ru';
  return (
    <Column modifiers={[fillMaxSize(), background('#F4F7F0'), cornerRadius(18), paddingAll(14)]}>
      <Text color="#365D34" style={{ fontSize: 12, fontWeight: 'bold' }}>
        {russian ? 'МОЙ ОГОРОД' : 'MY GARDEN'}
      </Text>
      <Text color="#263A28" style={{ fontSize: 22, fontWeight: 'bold' }}>
        {props.bedCount} {russian ? 'грядок' : 'beds'}
      </Text>
      <Text color="#365D34" style={{ fontSize: 15, fontWeight: 'bold' }}>
        {props.plantingCount} {russian ? 'посадок' : 'plantings'}
      </Text>
      <Text color="#71806D" style={{ fontSize: 11 }}>
        {props.noteCount} {russian ? 'записей в дневнике' : 'diary notes'}
      </Text>
    </Column>
  );
};

export default createWidget('GardenSummaryWidget', GardenSummaryWidget, {
  bedCount: 0,
  plantingCount: 0,
  noteCount: 0,
  language: 'ru'
});
