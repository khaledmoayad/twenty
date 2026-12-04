import { Logger } from '@nestjs/common';

import { type AxiosInstance } from 'axios';

import { AddressAutocompleteGooglePlacesDriver } from 'src/engine/core-modules/geo-map/drivers/google-places/address-autocomplete-google-places.driver';

type HttpClientMock = {
  get: jest.Mock;
  post: jest.Mock;
};

const PLACE_DETAILS_URL = 'https://places.googleapis.com/v1/places';

const SUGGESTIONS_FIELD_MASK =
  'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text';

const DETAILS_FIELD_MASK = 'addressComponents,location';

const buildDriver = (): {
  driver: AddressAutocompleteGooglePlacesDriver;
  httpClient: HttpClientMock;
} => {
  const httpClient: HttpClientMock = {
    get: jest.fn(),
    post: jest.fn(),
  };

  return {
    driver: new AddressAutocompleteGooglePlacesDriver(
      'test-api-key',
      httpClient as unknown as AxiosInstance,
    ),
    httpClient,
  };
};

const buildAxiosError = ({
  status,
  statusName,
  message,
}: {
  status: number;
  statusName: string;
  message: string;
}) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    isAxiosError: true,
    code: 'ERR_BAD_REQUEST',
    response: {
      status,
      data: {
        error: {
          code: status,
          status: statusName,
          message,
        },
      },
    },
  });

describe('AddressAutocompleteGooglePlacesDriver', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('getSuggestions', () => {
    it('should call the Places API (New) autocomplete endpoint and map suggestions', async () => {
      const { driver, httpClient } = buildDriver();

      httpClient.post.mockResolvedValue({
        data: {
          suggestions: [
            {
              placePrediction: {
                placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
                text: {
                  text: '48 Pirrama Road, Pyrmont NSW 2009, Australia',
                },
              },
            },
          ],
        },
      });

      const result = await driver.getSuggestions({
        query: '48 Pirrama',
        sessionToken: 'session-token',
        country: 'AU',
        isCityOnly: true,
      });

      expect(result).toEqual([
        {
          text: '48 Pirrama Road, Pyrmont NSW 2009, Australia',
          placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
        },
      ]);
      expect(httpClient.post).toHaveBeenCalledWith(
        'https://places.googleapis.com/v1/places:autocomplete',
        {
          input: '48 Pirrama',
          sessionToken: 'session-token',
          includedRegionCodes: ['au'],
          includedPrimaryTypes: ['(cities)'],
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': 'test-api-key',
            'X-Goog-FieldMask': SUGGESTIONS_FIELD_MASK,
          },
        },
      );
    });

    it('should omit optional parameters when they are not provided', async () => {
      const { driver, httpClient } = buildDriver();

      httpClient.post.mockResolvedValue({ data: {} });

      const result = await driver.getSuggestions({ query: 'Paris' });

      expect(result).toEqual([]);
      expect(httpClient.post).toHaveBeenCalledWith(
        'https://places.googleapis.com/v1/places:autocomplete',
        { input: 'Paris' },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': 'test-api-key',
            'X-Goog-FieldMask': SUGGESTIONS_FIELD_MASK,
          },
        },
      );
    });

    it('should log and return an empty array when the API rejects the request', async () => {
      const { driver, httpClient } = buildDriver();
      const loggerErrorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      httpClient.post.mockRejectedValue(
        buildAxiosError({
          status: 403,
          statusName: 'PERMISSION_DENIED',
          message: 'Places API (New) has not been used in project 123 before',
        }),
      );

      await expect(driver.getSuggestions({ query: 'Paris' })).resolves.toEqual(
        [],
      );

      expect(loggerErrorSpy).toHaveBeenCalledWith(
        'Google Places autocomplete request failed (HTTP 403): PERMISSION_DENIED - Places API (New) has not been used in project 123 before',
      );
    });

    it('should log non-axios errors', async () => {
      const { driver, httpClient } = buildDriver();
      const loggerErrorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      httpClient.post.mockRejectedValue(new Error('socket hang up'));

      await driver.getSuggestions({ query: 'Paris' });

      expect(loggerErrorSpy).toHaveBeenCalledWith(
        'Google Places autocomplete request failed',
        expect.stringContaining('socket hang up'),
      );
    });
  });

  describe('getAddressDetails', () => {
    it('should call the Places API (New) details endpoint and map address components', async () => {
      const { driver, httpClient } = buildDriver();

      httpClient.get.mockResolvedValue({
        data: {
          addressComponents: [
            { longText: '48', shortText: '48', types: ['street_number'] },
            {
              longText: 'Pirrama Road',
              shortText: 'Pirrama Rd',
              types: ['route'],
            },
            {
              longText: 'Pyrmont',
              shortText: 'Pyrmont',
              types: ['locality', 'political'],
            },
            {
              longText: 'New South Wales',
              shortText: 'NSW',
              types: ['administrative_area_level_1', 'political'],
            },
            {
              longText: 'Australia',
              shortText: 'AU',
              types: ['country', 'political'],
            },
            { longText: '2009', shortText: '2009', types: ['postal_code'] },
          ],
          location: { latitude: -33.866489, longitude: 151.1958561 },
        },
      });

      const result = await driver.getAddressDetails({
        placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
        sessionToken: 'session-token',
      });

      expect(result).toEqual({
        street: '48 Pirrama Road',
        city: 'Pyrmont',
        state: 'New South Wales',
        country: 'AU',
        postcode: '2009',
        location: { lat: -33.866489, lng: 151.1958561 },
      });
      expect(httpClient.get).toHaveBeenCalledWith(
        `${PLACE_DETAILS_URL}/ChIJN1t_tDeuEmsRUsoyG83frY4?sessionToken=session-token`,
        {
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': 'test-api-key',
            'X-Goog-FieldMask': DETAILS_FIELD_MASK,
          },
        },
      );
    });

    it('should not append a session token when none is provided', async () => {
      const { driver, httpClient } = buildDriver();

      httpClient.get.mockResolvedValue({ data: {} });

      await driver.getAddressDetails({ placeId: 'place-id' });

      expect(httpClient.get).toHaveBeenCalledWith(
        `${PLACE_DETAILS_URL}/place-id`,
        {
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': 'test-api-key',
            'X-Goog-FieldMask': DETAILS_FIELD_MASK,
          },
        },
      );
    });

    it('should log and return an empty object when the API rejects the request', async () => {
      const { driver, httpClient } = buildDriver();
      const loggerErrorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      httpClient.get.mockRejectedValue(
        buildAxiosError({
          status: 403,
          statusName: 'PERMISSION_DENIED',
          message: 'Places API (New) has not been used in project 123 before',
        }),
      );

      await expect(
        driver.getAddressDetails({ placeId: 'place-id' }),
      ).resolves.toEqual({});

      expect(loggerErrorSpy).toHaveBeenCalledWith(
        'Google Places place details request failed (HTTP 403): PERMISSION_DENIED - Places API (New) has not been used in project 123 before',
      );
    });
  });
});
