import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  NodeOperationError,
} from 'n8n-workflow';
import OpenAI from 'openai';

export class SensitiveDataRemover implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'پاک‌کننده اطلاعات حساس',
    name: 'sensitiveDataRemover',
    icon: 'fa:shield-alt',
    group: ['transform'],
    version: 1,
    description: 'شناسایی و حذف اطلاعات حساس با استفاده از OpenAI',
    defaults: {
      name: 'پاک‌کننده اطلاعات حساس',
    },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [],
    properties: [
      {
        displayName: 'OpenAI API Key',
        name: 'apiKey',
        type: 'string',
        typeOptions: {
          password: true,
        },
        default: '',
        required: true,
        description: 'کلید API OpenAI شما',
      },
      {
        displayName: 'Model',
        name: 'model',
        type: 'options',
        options: [
          {
            name: 'GPT-4',
            value: 'gpt-4',
          },
          {
            name: 'GPT-4 Turbo',
            value: 'gpt-4-turbo-preview',
          },
          {
            name: 'GPT-3.5 Turbo',
            value: 'gpt-3.5-turbo',
          },
        ],
        default: 'gpt-3.5-turbo',
        description: 'مدل OpenAI که می‌خواهید استفاده کنید',
      },
      {
        displayName: 'Input Text',
        name: 'inputText',
        type: 'string',
        default: '={{ $json.text }}',
        required: true,
        description: 'متنی که می‌خواهید اطلاعات حساس آن را پاک کنید',
        typeOptions: {
          rows: 4,
        },
      },
      {
        displayName: 'Sensitive Data Types',
        name: 'dataTypes',
        type: 'multiOptions',
        options: [
          {
            name: 'شماره تلفن',
            value: 'phone',
          },
          {
            name: 'آدرس ایمیل',
            value: 'email',
          },
          {
            name: 'کد ملی',
            value: 'nationalId',
          },
          {
            name: 'آدرس',
            value: 'address',
          },
          {
            name: 'شماره کارت بانکی',
            value: 'cardNumber',
          },
          {
            name: 'نام و نام خانوادگی',
            value: 'fullName',
          },
        ],
        default: ['phone', 'email', 'nationalId', 'address', 'cardNumber', 'fullName'],
        description: 'نوع اطلاعات حساسی که می‌خواهید حذف شوند',
      },
      {
        displayName: 'Replacement Character',
        name: 'replacementChar',
        type: 'string',
        default: '*',
        description: 'کاراکتری که جایگزین اطلاعات حساس می‌شود',
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const apiKey = this.getNodeParameter('apiKey', i) as string;
        const model = this.getNodeParameter('model', i) as string;
        const inputText = this.getNodeParameter('inputText', i) as string;
        const dataTypes = this.getNodeParameter('dataTypes', i) as string[];
        const replacementChar = this.getNodeParameter('replacementChar', i) as string;

        if (!apiKey) {
          throw new NodeOperationError(this.getNode(), 'API Key الزامی است');
        }

        if (!inputText) {
          throw new NodeOperationError(this.getNode(), 'متن ورودی الزامی است');
        }

        const openai = new OpenAI({
          apiKey: apiKey,
        });

        const dataTypesText = dataTypes
          .map((type) => {
            const typeNames: { [key: string]: string } = {
              phone: 'شماره تلفن',
              email: 'آدرس ایمیل',
              nationalId: 'کد ملی',
              address: 'آدرس',
              cardNumber: 'شماره کارت بانکی',
              fullName: 'نام و نام خانوادگی',
            };
            return typeNames[type] || type;
          })
          .join('، ');

        const prompt = `شما یک ابزار برای محافظت از حریم خصوصی هستید. متن زیر را بخوانید و تمام موارد زیر را با "${replacementChar}" جایگزین کنید:
${dataTypesText}

مهم: فقط متن پردازش شده را برگردانید، بدون توضیح اضافه.

متن ورودی:
${inputText}`;

        const completion = await openai.chat.completions.create({
          model: model,
          messages: [
            {
              role: 'system',
              content: 'شما یک ابزار برای حذف اطلاعات حساس هستید. فقط متن پردازش شده را برگردانید.',
            },
            {
              role: 'user',
              content: prompt,
            },
          ],
          temperature: 0.3,
        });

        const cleanedText = completion.choices[0]?.message?.content?.trim() || inputText;

        returnData.push({
          json: {
            originalText: inputText,
            cleanedText: cleanedText,
            dataTypesRemoved: dataTypes,
            model: model,
          },
          pairedItem: i,
        });
      } catch (error: any) {
        if (this.continueOnFail()) {
          returnData.push({
            json: {
              error: error.message,
            },
            pairedItem: i,
          });
          continue;
        }
        throw new NodeOperationError(this.getNode(), error.message);
      }
    }

    return [returnData];
  }
}
