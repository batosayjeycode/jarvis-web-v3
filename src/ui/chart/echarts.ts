// The ECharts setup, loaded only when a chart is shown (chunk `charts`, never in the entry). Only the chart
// types and components UiChart uses are registered, so the rest of ECharts is tree-shaken. SVG renderer:
// crisp at any zoom, lighter on memory than canvas for dashboard-sized charts.
import { use } from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import VChart from 'vue-echarts';

use([LineChart, BarChart, PieChart, GridComponent, LegendComponent, TooltipComponent, AriaComponent, SVGRenderer]);

export default VChart;
