import gettyIrises from '../../tests/fixtures/getty-irises.json';
import brokenAntipatterns from '../../tests/fixtures/broken-antipatterns.json';

const yaleLandscape = {
  '@context': 'https://linked.art/ns/v1/linked-art.json',
  id: 'https://lux.collections.yale.edu/data/object/yba-1981-259-1',
  type: 'HumanMadeObject',
  _label: 'Hadleigh Castle, The Mouth of the Thames',
  classified_as: [
    {
      id: 'https://vocab.getty.edu/aat/300033618',
      type: 'Type',
      _label: 'paintings (visual works)',
    },
  ],
  identified_by: [
    {
      type: 'Name',
      content: 'Hadleigh Castle, The Mouth of the Thames--Morning after a Stormy Night',
      classified_as: [
        {
          id: 'https://vocab.getty.edu/aat/300404670',
          type: 'Type',
          _label: 'Primary Name',
        },
      ],
    },
  ],
  made_of: [
    {
      id: 'https://vocab.getty.edu/aat/300015050',
      type: 'Material',
      _label: 'oil paint',
    },
  ],
  dimension: [
    {
      type: 'Dimension',
      value: 121.9,
      unit: {
        id: 'https://vocab.getty.edu/aat/300379098',
        type: 'MeasurementUnit',
        _label: 'centimeters',
      },
      classified_as: [
        {
          id: 'https://vocab.getty.edu/aat/300055644',
          type: 'Type',
          _label: 'height',
        },
      ],
    },
  ],
  produced_by: {
    type: 'Production',
    carried_out_by: [
      {
        id: 'https://vocab.getty.edu/ulan/500115382',
        type: 'Person',
        _label: 'John Constable',
      },
    ],
    timespan: {
      type: 'TimeSpan',
      begin_of_the_begin: '1829-01-01T00:00:00Z',
      end_of_the_end: '1829-12-31T23:59:59Z',
    },
    took_place_at: [
      {
        id: 'https://vocab.getty.edu/tgn/7011781',
        type: 'Place',
        _label: 'London, England',
        defined_by: 'POINT(-0.1276 51.5072)',
      },
    ],
  },
};

const rijksmuseumNightWatch = {
  '@context': 'https://linked.art/ns/v1/linked-art.json',
  id: 'https://id.rijksmuseum.nl/200107928',
  type: 'HumanMadeObject',
  _label: 'The Night Watch',
  classified_as: [
    {
      id: 'https://vocab.getty.edu/aat/300033618',
      type: 'Type',
      _label: 'paintings (visual works)',
    },
  ],
  identified_by: [
    {
      type: 'Name',
      content: 'The Night Watch',
      classified_as: [
        {
          id: 'https://vocab.getty.edu/aat/300404670',
          type: 'Type',
          _label: 'Primary Name',
        },
      ],
    },
    {
      type: 'Name',
      content: 'De Nachtwacht',
    },
  ],
  made_of: [
    {
      id: 'https://vocab.getty.edu/aat/300015050',
      type: 'Material',
      _label: 'oil paint',
    },
    {
      id: 'https://vocab.getty.edu/aat/300014078',
      type: 'Material',
      _label: 'canvas',
    },
  ],
  dimension: [
    {
      type: 'Dimension',
      value: 379.5,
      unit: {
        id: 'https://vocab.getty.edu/aat/300379098',
        type: 'MeasurementUnit',
        _label: 'centimeters',
      },
    },
  ],
  produced_by: {
    type: 'Production',
    carried_out_by: [
      {
        id: 'https://vocab.getty.edu/ulan/500011051',
        type: 'Person',
        _label: 'Rembrandt van Rijn',
      },
    ],
    timespan: {
      type: 'TimeSpan',
      begin_of_the_begin: '1642-01-01T00:00:00Z',
      end_of_the_end: '1642-12-31T23:59:59Z',
    },
    took_place_at: [
      {
        id: 'https://vocab.getty.edu/tgn/7006952',
        type: 'Place',
        _label: 'Amsterdam, Netherlands',
        defined_by: 'POINT(4.8952 52.3702)',
      },
    ],
  },
  changed_ownership_through: [
    {
      type: 'Acquisition',
      _label: 'Loan to Rijksmuseum by City of Amsterdam',
      classified_as: [
        {
          id: 'https://vocab.getty.edu/aat/300417642',
          type: 'Type',
          _label: 'loan',
        },
      ],
      timespan: {
        type: 'TimeSpan',
        begin_of_the_begin: '1808-01-01T00:00:00Z',
        end_of_the_end: '1808-12-31T23:59:59Z',
      },
      transferred_title_from: [
        {
          id: 'https://www.wikidata.org/entity/Q727',
          type: 'Group',
          _label: 'City of Amsterdam',
        },
      ],
      transferred_title_to: [
        {
          id: 'https://vocab.getty.edu/ulan/500246547',
          type: 'Group',
          _label: 'Rijksmuseum',
        },
      ],
      took_place_at: [
        {
          id: 'https://vocab.getty.edu/tgn/7006952',
          type: 'Place',
          _label: 'Rijksmuseum, Amsterdam',
          defined_by: 'POINT(4.8852 52.3600)',
        },
      ],
    },
  ],
};

export const PRESETS: Record<string, string> = {
  getty: JSON.stringify(gettyIrises, null, 2),
  yale: JSON.stringify(yaleLandscape, null, 2),
  rijksmuseum: JSON.stringify(rijksmuseumNightWatch, null, 2),
  broken: JSON.stringify(brokenAntipatterns, null, 2),
};
