import { CompletionDto, HabitDto } from '../api/api-contracts';
import { Completion } from '../../models/completion/completion.model';
import { Habit } from '../../models/habit/habit.model';

export function toHabitDto(habit: Habit): HabitDto {
  const { syncState: _syncState, ...dto } = habit;
  return dto;
}

export function fromHabitDto(dto: HabitDto): Habit {
  return { ...dto, syncState: 'synced' };
}

export function toCompletionDto(completion: Completion): CompletionDto {
  const { syncState: _syncState, ...dto } = completion;
  return dto;
}

export function fromCompletionDto(dto: CompletionDto): Completion {
  return { ...dto, syncState: 'synced' };
}
