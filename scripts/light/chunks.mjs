// Share one cached runtime across tools. Keep its CommonJS helpers with
// React so a lazy tool does not depend back on the bootstrap module.
export const rolldownOptions = {
  output: {
    codeSplitting: {
      groups: [
        {
          name: 'react',
          test: /node_modules\/(?:react|react-dom|scheduler)\/|rolldown\/runtime\.js/,
          priority: 40,
        },
        { name: 'icons', test: /node_modules\/lucide-react\//, priority: 25 },
      ],
    },
  },
}
