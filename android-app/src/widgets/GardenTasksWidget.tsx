import { Column, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

type GardenTasksProps = {
  taskCount: number;
  firstTaskTitle: string;
  language: 'ru' | 'en';
};

const GardenTasksWidget = (props: GardenTasksProps) => {
  'widget';
  const russian = props.language === 'ru';
  return (
    <Column modifiers={[fillMaxSize(), background('#E8F0E3'), cornerRadius(18), paddingAll(14)]}>
      <Text color="#365D34" style={{ fontSize: 12, fontWeight: 'bold' }}>
        {russian ? 'ПЛАН НА СЕГОДНЯ' : 'TODAY'}
      </Text>
      <Text color="#263A28" style={{ fontSize: 22, fontWeight: 'bold' }}>
        {props.taskCount} {russian ? 'задач' : 'tasks'}
      </Text>
      <Text color="#365D34" style={{ fontSize: 12 }}>
        {props.firstTaskTitle || (russian ? 'На сегодня дел пока нет' : 'No tasks for today')}
      </Text>
    </Column>
  );
};

export default createWidget('GardenTasksWidget', GardenTasksWidget, {
  taskCount: 0,
  firstTaskTitle: '',
  language: 'ru'
});
