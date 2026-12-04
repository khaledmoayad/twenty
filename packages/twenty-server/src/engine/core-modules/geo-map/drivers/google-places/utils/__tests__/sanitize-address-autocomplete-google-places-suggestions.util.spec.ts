import { sanitizeAddressAutocompleteGooglePlacesSuggestions } from 'src/engine/core-modules/geo-map/drivers/google-places/utils/sanitize-address-autocomplete-google-places-suggestions.util';

// Real Google Places Autocomplete (New) suggestions format
const GOOGLE_SUGGESTIONS = [
  {
    placePrediction: {
      placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
      text: { text: '48 Pirrama Road, Pyrmont NSW 2009, Australia' },
    },
  },
  {
    placePrediction: {
      placeId: 'ChIJaXQRs6lZwokRY6EFpJnhNNE',
      text: { text: '111 8th Avenue, New York, NY 10011, USA' },
    },
  },
  {
    placePrediction: {
      placeId: 'ChIJLU7jZClu5kcR4PcOOO6p3I0',
      text: { text: 'Eiffel Tower, Avenue Anatole France, Paris, France' },
    },
  },
];

describe('sanitizeAddressAutocompleteGooglePlacesSuggestions', () => {
  it('should return empty array for empty input', () => {
    expect(sanitizeAddressAutocompleteGooglePlacesSuggestions([])).toEqual([]);
  });

  it('should map place predictions to text and placeId', () => {
    const result =
      sanitizeAddressAutocompleteGooglePlacesSuggestions(GOOGLE_SUGGESTIONS);

    expect(result).toEqual([
      {
        text: '48 Pirrama Road, Pyrmont NSW 2009, Australia',
        placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
      },
      {
        text: '111 8th Avenue, New York, NY 10011, USA',
        placeId: 'ChIJaXQRs6lZwokRY6EFpJnhNNE',
      },
      {
        text: 'Eiffel Tower, Avenue Anatole France, Paris, France',
        placeId: 'ChIJLU7jZClu5kcR4PcOOO6p3I0',
      },
    ]);
  });

  it('should map a single place prediction', () => {
    const result = sanitizeAddressAutocompleteGooglePlacesSuggestions([
      GOOGLE_SUGGESTIONS[0],
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].text).toBe('48 Pirrama Road, Pyrmont NSW 2009, Australia');
    expect(result[0].placeId).toBe('ChIJN1t_tDeuEmsRUsoyG83frY4');
  });

  it('should skip query predictions', () => {
    const result = sanitizeAddressAutocompleteGooglePlacesSuggestions([
      GOOGLE_SUGGESTIONS[0],
      { queryPrediction: { text: { text: 'Pirrama Road' } } },
    ]);

    expect(result).toEqual([
      {
        text: '48 Pirrama Road, Pyrmont NSW 2009, Australia',
        placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
      },
    ]);
  });

  it('should skip predictions without a placeId or text', () => {
    const result = sanitizeAddressAutocompleteGooglePlacesSuggestions([
      { placePrediction: { text: { text: 'No place id' } } },
      { placePrediction: { placeId: 'place-without-text' } },
      { placePrediction: {} },
      {},
    ]);

    expect(result).toEqual([]);
  });
});
