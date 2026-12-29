import type { Meta, StoryObj } from '@storybook/react';
import { MapPin } from 'lucide-react';
import { CountPill } from '../../src/components/data/CountPill';

const meta = {
  title: 'Data/CountPill',
  component: CountPill,
  tags: ['autodocs'],
  args: { icon: MapPin, label: 'Riverside', count: 42 },
  argTypes: { hue: { control: { type: 'range', min: 0, max: 360 } } },
} satisfies Meta<typeof CountPill>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const AsLink: Story = {
  args: {
    renderLink: ({ className, title, children }) => (
      <a href="#maps" className={className} title={title}>
        {children}
      </a>
    ),
  },
};
export const Wrapping: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, width: 380 }}>
      {['Harbor', 'Old Town', 'Cliffside Village', 'Northern Pass', 'Lagoon'].map((n, i) => (
        <CountPill key={n} icon={MapPin} label={n} count={(i + 2) * 11} />
      ))}
    </div>
  ),
};
